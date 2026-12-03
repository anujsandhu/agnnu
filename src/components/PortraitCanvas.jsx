import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { processPortraitPixelsInWorker } from '../workers/portraitWorkerClient.js';

const PHRASE = 'i love you ';
const TARGET_COLS_PHONE = 112;
const TARGET_COLS_DESKTOP = 140;
const TARGET_COLS_PHONE_EMOJI = 58;
const TARGET_COLS_DESKTOP_EMOJI = 78;
const FONT_FAMILY = '"SF Mono", "JetBrains Mono", "Fira Code", Menlo, Consolas, monospace';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

const hash2D = (x, y) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
};

const buildNaturalColorStr = (lum, r, g, b) => {
  const gain = 0.36 + Math.pow(lum, 0.95) * 0.86;
  return `rgb(${clamp(Math.round(r * gain), 0, 255)},${clamp(Math.round(g * gain), 0, 255)},${clamp(Math.round(b * gain), 0, 255)})`;
};

const PortraitCanvas = forwardRef(function PortraitCanvas(
  { portraits, currentIndex, motion, renderMode, autoMorph, onAutoAdvance, contained = false },
  ref
) {
  const canvasRef = useRef(null);
  const propsRef = useRef({ portraits, currentIndex, motion, renderMode, autoMorph, onAutoAdvance, contained });
  propsRef.current = { portraits, currentIndex, motion, renderMode, autoMorph, onAutoAdvance, contained };

  const engineRef = useRef(null);

  const buildExportCanvas = () => {
    const src = canvasRef.current;
    if (!src) return null;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const octx = out.getContext('2d');
    octx.fillStyle = '#070305';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(src, 0, 0);
    return out;
  };

  useImperativeHandle(ref, () => ({
    toBlob: () =>
      new Promise((resolve) => {
        const out = buildExportCanvas();
        if (out?.toBlob) out.toBlob(resolve, 'image/png');
        else resolve(null);
      }),
    toDataURL: () => buildExportCanvas()?.toDataURL('image/png') || ''
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx =
      canvas.getContext('2d', { alpha: true, desynchronized: true }) ||
      canvas.getContext('2d', { alpha: true });

    const sampleCanvas = document.createElement('canvas');
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    const backdropCanvas = document.createElement('canvas');
    const backdropCtx = backdropCanvas.getContext('2d');
    const targetBackdropCanvas = document.createElement('canvas');
    const targetBackdropCtx = targetBackdropCanvas.getContext('2d');
    const auraCanvas = document.createElement('canvas');
    const auraCtx = auraCanvas.getContext('2d');

    let baseHeartCanvas = null;
    const tintedHeartSprites = new Map();

    const getBaseHeartCanvas = () => {
      if (baseHeartCanvas) return baseHeartCanvas;
      const size = 32;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const cctx = c.getContext('2d');
      cctx.textAlign = 'center';
      cctx.textBaseline = 'middle';
      cctx.font = '26px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      cctx.fillText('🤍', size / 2, size / 2 + 1);
      baseHeartCanvas = c;
      return baseHeartCanvas;
    };

    const MAX_HEART_SPRITES = 220;
    const getTintedHeartSprite = (r, g, b, lum) => {
      const gain = 0.42 + Math.pow(lum, 0.9) * 0.78;
      const qr = clamp(Math.round((r * gain) / 16) * 16, 0, 255);
      const qg = clamp(Math.round((g * gain) / 16) * 16, 0, 255);
      const qb = clamp(Math.round((b * gain) / 16) * 16, 0, 255);
      const key = (qr << 16) | (qg << 8) | qb;

      const existing = tintedHeartSprites.get(key);
      if (existing) {
        // Refresh LRU order
        tintedHeartSprites.delete(key);
        tintedHeartSprites.set(key, existing);
        return existing;
      }

      if (tintedHeartSprites.size >= MAX_HEART_SPRITES) {
        const oldestKey = tintedHeartSprites.keys().next().value;
        tintedHeartSprites.delete(oldestKey);
      }

      const size = 32;
      const base = getBaseHeartCanvas();
      const sp = document.createElement('canvas');
      sp.width = size;
      sp.height = size;
      const sctx = sp.getContext('2d');
      sctx.drawImage(base, 0, 0);
      sctx.globalCompositeOperation = 'multiply';
      sctx.fillStyle = `rgb(${qr},${qg},${qb})`;
      sctx.fillRect(0, 0, size, size);
      sctx.globalCompositeOperation = 'destination-in';
      sctx.drawImage(base, 0, 0);
      sctx.globalCompositeOperation = 'source-over';
      tintedHeartSprites.set(key, sp);
      return sp;
    };

    const eng = {
      width: 0,
      height: 0,
      dpr: 1,
      cols: 0,
      rows: 0,
      cellW: 0,
      cellH: 0,
      boxRect: { x: 0, y: 0, w: 0, h: 0 },
      targetBoxRect: { x: 0, y: 0, w: 0, h: 0 },
      fontSpec: '600 6px monospace',
      fontLight: '400 6px monospace',
      cells: [],
      targetCells: null,
      activeCells: [],
      rainDrops: [],
      ambientDust: [],
      pulses: [],
      morphActive: false,
      morphStart: 0,
      morphDuration: 1300,
      lastAutoSwitch: performance.now(),
      autoInterval: 9500,
      pointer: { active: false, x: -9999, y: -9999, vx: 0, vy: 0, lastX: 0, lastY: 0, downTime: 0, moved: false },
      tilt: { x: 0, y: 0 },
      loadedPortraitId: null,
      loadedMode: propsRef.current.renderMode
    };

    const initRainAndDust = () => {
      eng.rainDrops = new Array(eng.cols).fill(0).map(() => ({
        y: Math.random() * eng.rows,
        speed: 14 + Math.random() * 24,
        len: 7 + Math.floor(Math.random() * 14)
      }));
      const dustChars = 'iloveyou';
      const dustCount = Math.min(48, Math.floor((eng.cols * eng.rows) / 170));
      eng.ambientDust = new Array(dustCount).fill(0).map((_, idx) => ({
        x: Math.random() * eng.width,
        y: Math.random() * eng.height,
        vy: -6 - Math.random() * 14,
        vx: (Math.random() - 0.5) * 6,
        phase: Math.random() * Math.PI * 2,
        glyph: dustChars[idx % dustChars.length]
      }));
    };

    const computeGridMetrics = () => {
      const isContained = Boolean(propsRef.current.contained);
      const parentRect = isContained ? canvas.parentElement?.getBoundingClientRect() : null;
      eng.width = parentRect && parentRect.width > 40 ? Math.round(parentRect.width) : window.innerWidth;
      eng.height = parentRect && parentRect.height > 40 ? Math.round(parentRect.height) : window.innerHeight;
      eng.dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(eng.width * eng.dpr);
      canvas.height = Math.floor(eng.height * eng.dpr);
      canvas.style.width = `${eng.width}px`;
      canvas.style.height = `${eng.height}px`;

      const isMobile = eng.width < 640;
      const isEmoji = propsRef.current.renderMode === 'emoji';
      const targetCols = isContained
        ? (isEmoji ? 60 : 120)
        : isEmoji
          ? (isMobile ? TARGET_COLS_PHONE_EMOJI : TARGET_COLS_DESKTOP_EMOJI)
          : (isMobile ? TARGET_COLS_PHONE : TARGET_COLS_DESKTOP);
      const effectiveW = isContained || isMobile ? eng.width : Math.min(eng.width, Math.round(eng.height * 0.68));
      const rawCellW = effectiveW / targetCols;

      if (isEmoji) {
        eng.cellW = rawCellW;
        eng.cellH = rawCellW;
      } else {
        const fontSize = Math.max(4.4, rawCellW / (isContained ? 0.62 : 0.618));
        ctx.setTransform(eng.dpr, 0, 0, eng.dpr, 0, 0);
        ctx.font = `600 ${fontSize.toFixed(2)}px ${FONT_FAMILY}`;
        const measuredW = ctx.measureText('M').width || rawCellW;
        eng.cellW = measuredW;
        eng.cellH = fontSize * 1.05;
        eng.fontSpec = `600 ${fontSize.toFixed(2)}px ${FONT_FAMILY}`;
        eng.fontLight = `400 ${fontSize.toFixed(2)}px ${FONT_FAMILY}`;
      }

      eng.cols = Math.max(32, Math.floor(eng.width / eng.cellW));
      eng.rows = Math.max(40, Math.floor(eng.height / eng.cellH));

      // Pre-render radial vignette aura once on resize to avoid per-frame gradient allocation
      auraCanvas.width = Math.max(1, eng.width);
      auraCanvas.height = Math.max(1, eng.height);
      const auraCy = isContained ? eng.height * 0.5 : eng.height * 0.36;
      const auraR = Math.max(eng.width, eng.height) * 0.58;
      const auraGrad = auraCtx.createRadialGradient(eng.width * 0.5, auraCy, auraR * 0.14, eng.width * 0.5, auraCy, auraR);
      auraGrad.addColorStop(0, 'rgba(5, 2, 4, 0.78)');
      auraGrad.addColorStop(0.65, 'rgba(5, 2, 4, 0.42)');
      auraGrad.addColorStop(1, 'rgba(5, 2, 4, 0)');
      auraCtx.clearRect(0, 0, auraCanvas.width, auraCanvas.height);
      auraCtx.fillStyle = auraGrad;
      auraCtx.fillRect(0, 0, auraCanvas.width, auraCanvas.height);

      initRainAndDust();
    };

    const samplePortrait = (portrait, destBackdropCanvas, destBackdropCtx) => {
      const { cols, rows, cellW, cellH } = eng;
      const img = portrait?.img;
      const iw = img?.naturalWidth || img?.width || 0;
      const ih = img?.naturalHeight || img?.height || 0;
      if (!img || !iw || !ih) return null;
      const focal = portrait.focal || { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.74 };

      const totalW = cols * cellW;
      const totalH = rows * cellH;
      const screenAspect = totalW / totalH;

      let boxCols = cols;
      let boxRows = rows;
      let offsetCol = 0;
      let offsetRow = 0;

      if (propsRef.current.contained) {
        boxCols = Math.max(16, cols);
        boxRows = Math.max(16, rows);
        offsetCol = 0;
        offsetRow = 0;
      } else if (screenAspect < 0.72) {
        const targetBoxAspect = (focal.portraitAspect || 0.82) * 0.9;
        const boxW = totalW * 0.98;
        const boxH = Math.min(totalH * 0.58, boxW / targetBoxAspect);
        boxCols = Math.max(20, Math.round(boxW / cellW));
        boxRows = Math.max(20, Math.round(boxH / cellH));
        offsetCol = Math.floor((cols - boxCols) / 2);
        offsetRow = Math.floor((rows - boxRows) * 0.30);
      } else {
        const targetBoxAspect = focal.portraitAspect || 0.82;
        const boxH = totalH * 0.64;
        const boxW = Math.min(totalW * 0.92, boxH * targetBoxAspect);
        boxCols = Math.max(20, Math.round(boxW / cellW));
        boxRows = Math.max(20, Math.round(boxH / cellH));
        offsetCol = Math.floor((cols - boxCols) / 2);
        offsetRow = Math.floor((rows - boxRows) * 0.32);
      }

      const startX = (eng.width - cols * cellW) * 0.5;
      const startY = (eng.height - rows * cellH) * 0.5;
      const boxRect = {
        x: startX + offsetCol * cellW,
        y: startY + offsetRow * cellH,
        w: boxCols * cellW,
        h: boxRows * cellH
      };

      const boxPixelAspect = (boxCols * cellW) / (boxRows * cellH);
      let sw;
      let sh;
      if (iw / ih > boxPixelAspect) {
        sh = ih / (focal.zoom || 1);
        sw = sh * boxPixelAspect;
      } else {
        sw = iw / (focal.zoom || 1);
        sh = sw / boxPixelAspect;
      }
      sw = Math.min(iw, sw);
      sh = Math.min(ih, sh);

      const cx = clamp(focal.x, 0.2, 0.8) * iw;
      const cy = clamp(focal.y, 0.2, 0.8) * ih;
      const sx = clamp(cx - sw / 2, 0, iw - sw);
      const sy = clamp(cy - sh / 2, 0, ih - sh);

      sampleCanvas.width = boxCols;
      sampleCanvas.height = boxRows;
      sampleCtx.imageSmoothingEnabled = true;
      sampleCtx.imageSmoothingQuality = 'high';
      sampleCtx.clearRect(0, 0, boxCols, boxRows);
      sampleCtx.drawImage(img, sx, sy, sw, sh, 0, 0, boxCols, boxRows);

      const imgData = sampleCtx.getImageData(0, 0, boxCols, boxRows).data;
      const rawLum = new Float32Array(boxCols * boxRows);
      for (let i = 0; i < boxCols * boxRows; i++) {
        const p = i * 4;
        rawLum[i] = (0.299 * imgData[p] + 0.587 * imgData[p + 1] + 0.114 * imgData[p + 2]) / 255;
      }

      destBackdropCanvas.width = boxCols;
      destBackdropCanvas.height = boxRows;
      const backImg = destBackdropCtx.createImageData(boxCols, boxRows);
      const backData = backImg.data;

      const cells = new Array(cols * rows);
      const isEmoji = propsRef.current.renderMode === 'emoji';
      const vignetteStrength = propsRef.current.contained ? 0.16 : (focal.vignette ?? 0.76);

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const idx = row * cols + col;
          const bx = col - offsetCol;
          const by = row - offsetRow;
          const xPos = startX + (col + 0.5) * cellW;
          const yPos = startY + (row + 0.5) * cellH;

          if (bx < 0 || bx >= boxCols || by < 0 || by >= boxRows) {
            cells[idx] = {
              col, row, baseX: xPos, baseY: yPos, ox: 0, oy: 0, vx: 0, vy: 0,
              lum: 0, mask: 0, color: '#000', emojiSprite: null,
              ch: PHRASE[(col + row * 4) % PHRASE.length],
              phase: hash2D(col, row)
            };
            continue;
          }

          const bi = by * boxCols + bx;
          const p = bi * 4;
          let r = imgData[p];
          let g = imgData[p + 1];
          let b = imgData[p + 2];
          let lum = rawLum[bi];

          const xL = Math.max(0, bx - 1);
          const xR = Math.min(boxCols - 1, bx + 1);
          const yU = Math.max(0, by - 1);
          const yD = Math.min(boxRows - 1, by + 1);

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

          const nx = (bx / (boxCols - 1)) * 2 - 1;
          const ny = (by / (boxRows - 1)) * 2 - 1;
          const dist = Math.hypot(nx * 1.02, (ny + 0.04) * 0.92);
          const edgeStart = 1.04 - vignetteStrength * 0.42;
          const mask = 1 - smoothstep((dist - edgeStart) / (1.06 - edgeStart));
          lum *= mask;

          const avg = (r + g + b) / 3;
          r = clamp(avg + (r - avg) * 1.18, 0, 255);
          g = clamp(avg + (g - avg) * 1.14, 0, 255);
          b = clamp(avg + (b - avg) * 1.10, 0, 255);

          backData[p] = r;
          backData[p + 1] = g;
          backData[p + 2] = b;
          backData[p + 3] = Math.round(lum * 255);

          cells[idx] = {
            col,
            row,
            baseX: xPos,
            baseY: yPos,
            ox: 0,
            oy: 0,
            vx: 0,
            vy: 0,
            lum,
            mask,
            color: lum > 0.025 ? buildNaturalColorStr(lum, r, g, b) : '#000',
            emojiSprite: (isEmoji && lum > 0.025) ? getTintedHeartSprite(r, g, b, lum) : null,
            ch: PHRASE[(col + row * 4) % PHRASE.length],
            phase: hash2D(col, row)
          };
        }
      }

      destBackdropCtx.putImageData(backImg, 0, 0);
      return { cells, boxRect, crop: { img, sx, sy, sw, sh } };
    };

    const rebuildActiveIndices = () => {
      eng.activeCells = [];
      for (let i = 0; i < eng.cells.length; i++) {
        const c = eng.cells[i];
        const t = eng.targetCells ? eng.targetCells[i] : null;
        if (c.lum > 0.025 || c.mask > 0.05 || (t && (t.lum > 0.025 || t.mask > 0.05))) {
          eng.activeCells.push(i);
        }
      }
    };

    const samplePortraitAsync = async (portrait, destBackdropCanvas, destBackdropCtx) => {
      const { cols, rows, cellW, cellH } = eng;
      const img = portrait?.img;
      const iw = img?.naturalWidth || img?.width || 0;
      const ih = img?.naturalHeight || img?.height || 0;
      if (!img || !iw || !ih) return null;
      const focal = portrait.focal || { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.74 };

      const totalW = cols * cellW;
      const totalH = rows * cellH;
      const screenAspect = totalW / totalH;

      let boxCols = cols;
      let boxRows = rows;
      let offsetCol = 0;
      let offsetRow = 0;

      if (propsRef.current.contained) {
        boxCols = Math.max(16, cols);
        boxRows = Math.max(16, rows);
      } else if (screenAspect < 0.72) {
        const targetBoxAspect = (focal.portraitAspect || 0.82) * 0.9;
        const boxW = totalW * 0.98;
        const boxH = Math.min(totalH * 0.58, boxW / targetBoxAspect);
        boxCols = Math.max(20, Math.round(boxW / cellW));
        boxRows = Math.max(20, Math.round(boxH / cellH));
        offsetCol = Math.floor((cols - boxCols) / 2);
        offsetRow = Math.floor((rows - boxRows) * 0.30);
      } else {
        const targetBoxAspect = focal.portraitAspect || 0.82;
        const boxH = totalH * 0.64;
        const boxW = Math.min(totalW * 0.92, boxH * targetBoxAspect);
        boxCols = Math.max(20, Math.round(boxW / cellW));
        boxRows = Math.max(20, Math.round(boxH / cellH));
        offsetCol = Math.floor((cols - boxCols) / 2);
        offsetRow = Math.floor((rows - boxRows) * 0.32);
      }

      const startX = (eng.width - cols * cellW) * 0.5;
      const startY = (eng.height - rows * cellH) * 0.5;
      const boxRect = {
        x: startX + offsetCol * cellW,
        y: startY + offsetRow * cellH,
        w: boxCols * cellW,
        h: boxRows * cellH
      };

      const boxPixelAspect = (boxCols * cellW) / (boxRows * cellH);
      let sw;
      let sh;
      if (iw / ih > boxPixelAspect) {
        sh = ih / (focal.zoom || 1);
        sw = sh * boxPixelAspect;
      } else {
        sw = iw / (focal.zoom || 1);
        sh = sw / boxPixelAspect;
      }
      sw = Math.min(iw, sw);
      sh = Math.min(ih, sh);

      const cx = clamp(focal.x, 0.2, 0.8) * iw;
      const cy = clamp(focal.y, 0.2, 0.8) * ih;
      const sx = clamp(cx - sw / 2, 0, iw - sw);
      const sy = clamp(cy - sh / 2, 0, ih - sh);

      sampleCanvas.width = boxCols;
      sampleCanvas.height = boxRows;
      sampleCtx.imageSmoothingEnabled = true;
      sampleCtx.imageSmoothingQuality = 'high';
      sampleCtx.clearRect(0, 0, boxCols, boxRows);
      sampleCtx.drawImage(img, sx, sy, sw, sh, 0, 0, boxCols, boxRows);

      const imgData = sampleCtx.getImageData(0, 0, boxCols, boxRows).data;
      const vignetteStrength = propsRef.current.contained ? 0.16 : (focal.vignette ?? 0.76);
      const workerRes = await processPortraitPixelsInWorker({
        boxCols,
        boxRows,
        vignetteStrength,
        imgData
      });
      if (!workerRes?.ok) {
        return samplePortrait(portrait, destBackdropCanvas, destBackdropCtx);
      }

      const outRgba = new Uint8ClampedArray(workerRes.outRgbaBuffer);
      const outLum = new Float32Array(workerRes.outLumBuffer);
      const outMask = new Float32Array(workerRes.outMaskBuffer);

      destBackdropCanvas.width = boxCols;
      destBackdropCanvas.height = boxRows;
      const backImg = destBackdropCtx.createImageData(boxCols, boxRows);
      backImg.data.set(outRgba);
      destBackdropCtx.putImageData(backImg, 0, 0);

      const cells = new Array(cols * rows);
      const isEmoji = propsRef.current.renderMode === 'emoji';

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const idx = row * cols + col;
          const bx = col - offsetCol;
          const by = row - offsetRow;
          const xPos = startX + (col + 0.5) * cellW;
          const yPos = startY + (row + 0.5) * cellH;

          if (bx < 0 || bx >= boxCols || by < 0 || by >= boxRows) {
            cells[idx] = {
              col, row, baseX: xPos, baseY: yPos, ox: 0, oy: 0, vx: 0, vy: 0,
              lum: 0, mask: 0, color: '#000', emojiSprite: null,
              ch: PHRASE[(col + row * 4) % PHRASE.length],
              phase: hash2D(col, row)
            };
            continue;
          }

          const bi = by * boxCols + bx;
          const p = bi * 4;
          const r = outRgba[p];
          const g = outRgba[p + 1];
          const b = outRgba[p + 2];
          const lum = outLum[bi];
          const mask = outMask[bi];

          cells[idx] = {
            col,
            row,
            baseX: xPos,
            baseY: yPos,
            ox: 0,
            oy: 0,
            vx: 0,
            vy: 0,
            lum,
            mask,
            color: lum > 0.025 ? buildNaturalColorStr(lum, r, g, b) : '#000',
            emojiSprite: (isEmoji && lum > 0.025) ? getTintedHeartSprite(r, g, b, lum) : null,
            ch: PHRASE[(col + row * 4) % PHRASE.length],
            phase: hash2D(col, row)
          };
        }
      }

      return { cells, boxRect, crop: { img, sx, sy, sw, sh } };
    };

    let morphRequestSeq = 0;
    const loadPortrait = (immediate = true) => {
      const { portraits: list, currentIndex: idx } = propsRef.current;
      const p = list[idx];
      if (!p) return;

      if (immediate || eng.cells.length !== eng.cols * eng.rows) {
        const res = samplePortrait(p, backdropCanvas, backdropCtx);
        if (!res) return;
        eng.loadedPortraitId = p.id;
        eng.loadedPortraitSrc = p.src;
        eng.loadedMode = propsRef.current.renderMode;
        eng.lastAutoSwitch = performance.now();
        eng.cells = res.cells;
        eng.boxRect = res.boxRect;
        eng.crop = res.crop;
        eng.targetCells = null;
        eng.targetCrop = null;
        eng.morphActive = false;
        rebuildActiveIndices();
      } else {
        const reqId = ++morphRequestSeq;
        eng.loadedPortraitId = p.id;
        eng.loadedPortraitSrc = p.src;
        eng.loadedMode = propsRef.current.renderMode;
        eng.lastAutoSwitch = performance.now();
        samplePortraitAsync(p, targetBackdropCanvas, targetBackdropCtx).then((res) => {
          if (!res || reqId !== morphRequestSeq) return;
          eng.targetCells = res.cells;
          eng.targetBoxRect = res.boxRect;
          eng.targetCrop = res.crop;
          eng.morphActive = true;
          eng.morphStart = performance.now();
          rebuildActiveIndices();
        });
      }
    };

    eng.computeGridMetrics = computeGridMetrics;
    eng.loadPortrait = loadPortrait;
    engineRef.current = eng;

    computeGridMetrics();
    loadPortrait(true);

    let rafId = 0;
    let lastFrameAt = performance.now();
    const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

    const renderFrame = (now) => {
      rafId = requestAnimationFrame(renderFrame);
      if (typeof document !== 'undefined' && document.hidden) {
        lastFrameAt = now;
        return;
      }
      const hasInteractiveInput =
        eng.morphActive ||
        eng.pointer.active ||
        eng.pulses.length > 0;
      const isContained = Boolean(propsRef.current.contained);
      const minIntervalMs = reducedMotionQuery?.matches
        ? 100
        : !hasInteractiveInput && isContained
          ? 34
          : 0;
      if (minIntervalMs > 0 && now - lastFrameAt < minIntervalMs) {
        return;
      }

      const dt = clamp((now - lastFrameAt) * 0.001, 0.001, 0.05);
      const dt60 = dt * 60;
      lastFrameAt = now;
      const { portraits: list, motion: curMotion, renderMode: curMode, autoMorph: isAuto, onAutoAdvance: advance } = propsRef.current;
      if (!list.length || !eng.cells.length) return;

      const t = now * 0.001;
      const phraseLen = PHRASE.length;
      const isEmojiMode = curMode === 'emoji';

      if (isAuto && list.length > 1 && !eng.morphActive && now - eng.lastAutoSwitch > eng.autoInterval) {
        eng.lastAutoSwitch = now;
        advance?.();
      }

      let morphGlobal = 0;
      if (eng.morphActive && eng.targetCells) {
        morphGlobal = clamp((now - eng.morphStart) / eng.morphDuration, 0, 1);
        if (morphGlobal >= 1) {
          for (let i = 0; i < eng.cells.length; i++) {
            const tc = eng.targetCells[i];
            const sc = eng.cells[i];
            sc.lum = tc.lum;
            sc.mask = tc.mask;
            sc.color = tc.color;
            sc.emojiSprite = tc.emojiSprite;
          }
          backdropCanvas.width = targetBackdropCanvas.width;
          backdropCanvas.height = targetBackdropCanvas.height;
          backdropCtx.drawImage(targetBackdropCanvas, 0, 0);
          eng.boxRect = eng.targetBoxRect;
          eng.crop = eng.targetCrop;
          eng.targetCells = null;
          eng.targetCrop = null;
          eng.morphActive = false;
          rebuildActiveIndices();
        }
      }

      ctx.setTransform(eng.dpr, 0, 0, eng.dpr, 0, 0);
      ctx.clearRect(0, 0, eng.width, eng.height);

      const centerX = eng.width * 0.5;
      const centerY = isContained ? eng.height * 0.5 : eng.height * 0.36;

      if (auraCanvas.width > 0 && auraCanvas.height > 0) {
        ctx.drawImage(auraCanvas, 0, 0, eng.width, eng.height);
      }

      const isRain = curMotion === 'rain';
      if (isRain) {
        for (let c = 0; c < eng.rainDrops.length; c++) {
          const drop = eng.rainDrops[c];
          drop.y += drop.speed * dt;
          if (drop.y - drop.len > eng.rows) {
            drop.y = -Math.random() * 14;
            drop.speed = 14 + Math.random() * 26;
          }
        }
      }

      for (let i = eng.pulses.length - 1; i >= 0; i--) {
        if (now - eng.pulses[i].start > 1600) eng.pulses.splice(i, 1);
      }

      const breathWave = Math.sin(t * 1.35);
      const breathScale = isContained
        ? 1 + breathWave * 0.004
        : curMotion === 'breathe'
          ? 1 + breathWave * 0.011
          : 1 + breathWave * 0.004;
      const pointerRadius = Math.min(eng.width, eng.height) * 0.24;

      if (eng.boxRect.w > 0 && curMotion !== 'particles') {
        ctx.save();
        ctx.translate(centerX + eng.tilt.x * 0.7, centerY + eng.tilt.y * 0.7);
        ctx.scale(breathScale, breathScale);
        ctx.translate(-centerX, -centerY);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        if (isContained && eng.crop?.img) {
          // Crisp Retina photo base inside Picture of the Day hero card
          ctx.globalAlpha = isEmojiMode ? 0.72 : 0.68;
          ctx.drawImage(
            eng.crop.img,
            eng.crop.sx,
            eng.crop.sy,
            eng.crop.sw,
            eng.crop.sh,
            eng.boxRect.x,
            eng.boxRect.y,
            eng.boxRect.w,
            eng.boxRect.h
          );
          ctx.globalAlpha = 1;
          ctx.fillStyle = 'rgba(8, 3, 5, 0.34)';
          ctx.fillRect(eng.boxRect.x, eng.boxRect.y, eng.boxRect.w, eng.boxRect.h);
        } else {
          const baseAlpha = isEmojiMode ? 0.38 : 0.28;
          if (eng.morphActive && eng.targetCells) {
            ctx.globalAlpha = baseAlpha * (1 - morphGlobal);
            ctx.drawImage(backdropCanvas, eng.boxRect.x, eng.boxRect.y, eng.boxRect.w, eng.boxRect.h);
            ctx.globalAlpha = baseAlpha * morphGlobal;
            ctx.drawImage(targetBackdropCanvas, eng.targetBoxRect.x, eng.targetBoxRect.y, eng.targetBoxRect.w, eng.targetBoxRect.h);
          } else {
            ctx.globalAlpha = baseAlpha;
            ctx.drawImage(backdropCanvas, eng.boxRect.x, eng.boxRect.y, eng.boxRect.w, eng.boxRect.h);
          }
        }
        ctx.restore();
      }

      if (!isEmojiMode) {
        ctx.font = eng.fontSpec;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
      }

      const { cells, targetCells: targets, activeCells: activeIndices, cols, rows } = eng;
      const halfCellW = eng.cellW * 0.54;
      const halfCellH = eng.cellH * 0.54;
      const emojiDrawSize = eng.cellW * 1.08;
      const hasPointer = eng.pointer.active;
      const hasPulses = eng.pulses.length > 0;

      for (let k = 0; k < activeIndices.length; k++) {
        const i = activeIndices[k];
        const cell = cells[i];

        let lum = cell.lum;
        let color = cell.color;
        let emojiSprite = cell.emojiSprite;
        let morphSpark = 0;

        if (targets) {
          const tc = targets[i];
          const nx = cell.col / cols - 0.5;
          const ny = cell.row / rows - 0.44;
          const radial = Math.hypot(nx, ny) * 0.65;
          const localT = smoothstep((morphGlobal * 1.55 - radial - cell.phase * 0.16) * 2.2);
          lum = lerp(lum, tc.lum, localT);
          if (localT > 0.5) {
            color = tc.color;
            emojiSprite = tc.emojiSprite;
          }
          morphSpark = Math.sin(localT * Math.PI) * 0.25;
        }

        let rainBoost = 0;
        if (isRain) {
          const drop = eng.rainDrops[cell.col];
          const distBehind = drop.y - cell.row;
          if (distBehind >= 0 && distBehind < drop.len) {
            rainBoost = (1 - distBehind / drop.len) * 0.55;
          }
        }

        if (lum < 0.025 && rainBoost < 0.05 && morphSpark < 0.05) {
          const decay = Math.pow(0.88, dt60);
          cell.ox *= decay;
          cell.oy *= decay;
          continue;
        }

        const dxC = cell.baseX - centerX;
        const dyC = cell.baseY - centerY;
        let drawX = centerX + dxC * breathScale + eng.tilt.x * (0.4 + lum * 0.6);
        let drawY = centerY + dyC * breathScale + eng.tilt.y * (0.4 + lum * 0.6);

        let touchBoost = 0;
        if (hasPointer) {
          const pdx = drawX - eng.pointer.x;
          const pdy = drawY - eng.pointer.y;
          const pdist = Math.hypot(pdx, pdy);
          if (pdist < pointerRadius && pdist > 0.001) {
            const influence = 1 - pdist / pointerRadius;
            const force = influence * influence;
            touchBoost = force * 0.34;
            const push = curMotion === 'particles' ? 14 : 5.5;
            cell.vx += ((pdx / pdist) * force * push * 0.28 + eng.pointer.vx * force * 0.08) * dt60;
            cell.vy += ((pdy / pdist) * force * push * 0.28 + eng.pointer.vy * force * 0.08) * dt60;
          }
        }

        let pulseBoost = 0;
        if (hasPulses) {
          for (let p = 0; p < eng.pulses.length; p++) {
            const pulse = eng.pulses[p];
            const age = (now - pulse.start) * 0.001;
            const ringR = age * Math.max(eng.width, eng.height) * 0.65;
            const dist = Math.hypot(drawX - pulse.x, drawY - pulse.y);
            const band = Math.max(0, 1 - Math.abs(dist - ringR) / 44);
            if (band > 0) {
              const fade = Math.max(0, 1 - age / 1.5);
              pulseBoost += band * fade * 0.42;
              if (dist > 0.01) {
                cell.vx += ((drawX - pulse.x) / dist) * band * fade * 1.4 * dt60;
                cell.vy += ((drawY - pulse.y) / dist) * band * fade * 1.4 * dt60;
              }
            }
          }
        }

        if (curMotion === 'particles') {
          const driftX = Math.sin(t * 1.4 + cell.phase * 12 + cell.row * 0.11) * 1.4 * (1 - lum * 0.6);
          const driftY = Math.cos(t * 1.2 + cell.phase * 9 + cell.col * 0.13) * 1.4 * (1 - lum * 0.6);
          cell.vx += (driftX - cell.ox) * 0.085 * dt60;
          cell.vy += (driftY - cell.oy) * 0.085 * dt60;
          const damp = Math.pow(0.82, dt60);
          cell.vx *= damp;
          cell.vy *= damp;
        } else {
          cell.vx += -cell.ox * 0.14 * dt60;
          cell.vy += -cell.oy * 0.14 * dt60;
          const damp = Math.pow(0.76, dt60);
          cell.vx *= damp;
          cell.vy *= damp;
        }

        cell.ox += cell.vx * dt60;
        cell.oy += cell.vy * dt60;
        drawX += cell.ox;
        drawY += cell.oy;

        let shimmer = 0;
        const wordIndex = Math.floor((cell.col + cell.row * 4) / phraseLen);
        if (curMotion === 'breathe') {
          shimmer = Math.sin(t * 2.1 + wordIndex * 0.9 + cell.row * 0.15) * 0.05;
        } else if (curMotion === 'shimmer') {
          const wave = Math.sin(t * 2.1 - (cell.col + cell.row) * 0.08);
          const twinkle = Math.pow(Math.max(0, Math.sin(t * 3.4 + wordIndex * 1.7 + cell.row * 0.5)), 5);
          shimmer = wave * 0.07 + twinkle * 0.25;
        } else if (curMotion === 'rain') {
          shimmer = rainBoost * 0.55 - 0.12 * (1 - lum);
        }

        const effectiveLum = clamp(lum + shimmer + touchBoost + pulseBoost + morphSpark, 0, 1);
        if (effectiveLum < 0.03) continue;

        if (isEmojiMode) {
          if (emojiSprite) {
            ctx.globalAlpha = clamp(0.45 + effectiveLum * 0.55, 0, 1);
            ctx.drawImage(emojiSprite, drawX - halfCellW, drawY - halfCellH, emojiDrawSize, emojiDrawSize);
          }
          continue;
        }

        if (cell.ch === ' ') continue;
        ctx.fillStyle = color;
        ctx.globalAlpha = clamp(0.32 + effectiveLum * 0.68, 0, 1);
        ctx.fillText(cell.ch, drawX, drawY);
      }

      ctx.font = eng.fontLight;
      ctx.fillStyle = 'rgba(255, 226, 214, 0.28)';
      for (let i = 0; i < eng.ambientDust.length; i++) {
        const d = eng.ambientDust[i];
        d.y += d.vy * dt;
        d.x += (d.vx + Math.sin(t + d.phase) * 4) * dt;
        if (d.y < -12) {
          d.y = eng.height + 10;
          d.x = Math.random() * eng.width;
        }
        ctx.globalAlpha = 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(t * 1.8 + d.phase));
        if (isEmojiMode) {
          ctx.drawImage(getBaseHeartCanvas(), d.x - 5, d.y - 5, 10, 10);
        } else {
          ctx.fillText(d.glyph, d.x, d.y);
        }
      }
      ctx.globalAlpha = 1;
    };
    rafId = requestAnimationFrame(renderFrame);

    const toCanvasCoords = (e) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onPointerDown = (e) => {
      if (!propsRef.current.contained) {
        canvas.setPointerCapture(e.pointerId);
      }
      const { x, y } = toCanvasCoords(e);
      eng.pointer.active = true;
      eng.pointer.x = x;
      eng.pointer.y = y;
      eng.pointer.lastX = x;
      eng.pointer.lastY = y;
      eng.pointer.vx = 0;
      eng.pointer.vy = 0;
      eng.pointer.downTime = performance.now();
      eng.pointer.moved = false;
    };

    const onPointerMove = (e) => {
      if (!eng.pointer.active && e.pointerType === 'touch') return;
      const { x, y } = toCanvasCoords(e);
      const dx = x - eng.pointer.lastX;
      const dy = y - eng.pointer.lastY;
      if (Math.hypot(dx, dy) > 4) eng.pointer.moved = true;
      eng.pointer.vx = clamp(dx, -24, 24);
      eng.pointer.vy = clamp(dy, -24, 24);
      eng.pointer.lastX = x;
      eng.pointer.lastY = y;
      eng.pointer.x = x;
      eng.pointer.y = y;
      if (e.pointerType !== 'touch') eng.pointer.active = true;
    };

    const onPointerUp = (e) => {
      const now = performance.now();
      const { x, y } = toCanvasCoords(e);
      if (!eng.pointer.moved && now - eng.pointer.downTime < 280) {
        eng.pulses.push({ x, y, start: now });
      }
      if (e.pointerType === 'touch') eng.pointer.active = false;
      eng.pointer.vx = 0;
      eng.pointer.vy = 0;
    };

    const onPointerLeave = () => {
      eng.pointer.active = false;
    };

    const onOrientation = (e) => {
      if (typeof e.gamma === 'number' && typeof e.beta === 'number') {
        eng.tilt.x = clamp(e.gamma / 30, -1, 1) * 5;
        eng.tilt.y = clamp((e.beta - 45) / 30, -1, 1) * 5;
      }
    };

    let resizeTimer = null;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        computeGridMetrics();
        loadPortrait(true);
      }, 120);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('resize', onResize);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      observer = new ResizeObserver(onResize);
      observer.observe(canvas.parentElement);
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(resizeTimer);
      observer?.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // Trigger portrait morph or mode recompute smoothly when React state changes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !portraits.length) return;
    const target = portraits[currentIndex];
    if (!target) return;

    if (eng.loadedMode !== renderMode) {
      eng.computeGridMetrics();
      eng.loadPortrait(true);
    } else if (!eng.cells.length || eng.loadedPortraitId !== target.id || eng.loadedPortraitSrc !== target.src) {
      eng.loadPortrait(eng.cells.length === 0);
    }
  }, [portraits, currentIndex, renderMode]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Living portrait made of i love you and hearts"
      className={`block h-full w-full cursor-crosshair ${contained ? 'touch-pan-y' : 'touch-none'}`}
    />
  );
});

export default PortraitCanvas;
