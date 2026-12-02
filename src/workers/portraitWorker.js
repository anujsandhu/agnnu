/**
 * Dedicated Web Worker for CPU-intensive Living Portrait luminance,
 * Sobel edge-detection, vignette masking, and saturation boosts off the UI thread.
 */
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

self.onmessage = (event) => {
  const { jobId, boxCols, boxRows, vignetteStrength, rgbaBuffer } = event.data || {};
  if (!rgbaBuffer || !boxCols || !boxRows) {
    self.postMessage({ jobId, ok: false });
    return;
  }

  const imgData = new Uint8ClampedArray(rgbaBuffer);
  const total = boxCols * boxRows;
  const rawLum = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    rawLum[i] = (0.299 * imgData[p] + 0.587 * imgData[p + 1] + 0.114 * imgData[p + 2]) / 255;
  }

  const outRgba = new Uint8ClampedArray(total * 4);
  const outLum = new Float32Array(total);
  const outMask = new Float32Array(total);

  for (let by = 0; by < boxRows; by++) {
    const yU = Math.max(0, by - 1);
    const yD = Math.min(boxRows - 1, by + 1);
    const ny = boxRows > 1 ? (by / (boxRows - 1)) * 2 - 1 : 0;

    for (let bx = 0; bx < boxCols; bx++) {
      const bi = by * boxCols + bx;
      const p = bi * 4;
      let r = imgData[p];
      let g = imgData[p + 1];
      let b = imgData[p + 2];
      let lum = rawLum[bi];

      const xL = Math.max(0, bx - 1);
      const xR = Math.min(boxCols - 1, bx + 1);

      const tl = rawLum[yU * boxCols + xL];
      const tc = rawLum[yU * boxCols + bx];
      const tr = rawLum[yU * boxCols + xR];
      const ml = rawLum[by * boxCols + xL];
      const mr = rawLum[by * boxCols + xR];
      const bl = rawLum[yD * boxCols + xL];
      const bc = rawLum[yD * boxCols + bx];
      const br = rawLum[yD * boxCols + xR];

      const localAvg = (tl + tc + tr + ml + lum + mr + bl + bc + br) / 9;
      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const edge = clamp(Math.hypot(gx, gy) * 0.7, 0, 1);

      const baseLum = lum < 0.04 ? 0 : Math.pow(lum, 0.86);
      lum = clamp(baseLum + (lum - localAvg) * 0.58 + edge * 0.05, 0, 1);
      lum = lum > 0.02 ? clamp(lum / (0.88 + 0.18 * lum), 0, 0.98) : 0;

      const nx = boxCols > 1 ? (bx / (boxCols - 1)) * 2 - 1 : 0;
      const dist = Math.hypot(nx * 1.02, (ny + 0.04) * 0.92);
      const edgeStart = 1.04 - vignetteStrength * 0.42;
      const mask = 1 - smoothstep((dist - edgeStart) / (1.06 - edgeStart));
      lum *= mask;

      const avg = (r + g + b) / 3;
      r = clamp(avg + (r - avg) * 1.18, 0, 255);
      g = clamp(avg + (g - avg) * 1.14, 0, 255);
      b = clamp(avg + (b - avg) * 1.10, 0, 255);

      outRgba[p] = r;
      outRgba[p + 1] = g;
      outRgba[p + 2] = b;
      outRgba[p + 3] = Math.round(lum * 255);
      outLum[bi] = lum;
      outMask[bi] = mask;
    }
  }

  self.postMessage(
    {
      jobId,
      ok: true,
      outRgbaBuffer: outRgba.buffer,
      outLumBuffer: outLum.buffer,
      outMaskBuffer: outMask.buffer
    },
    [outRgba.buffer, outLum.buffer, outMask.buffer]
  );
};
