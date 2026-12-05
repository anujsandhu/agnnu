import { useEffect, useRef, useState } from 'react';
import { loadImage } from '../utils/imageCache.js';
import { processPortraitPixelsInWorker } from '../workers/portraitWorkerClient.js';

const GLYPHS = ['.:', ':;-+=', 'ax023*', 'AK%5678', 'MW@9&#'];
const BACKGROUND = '#140e17';
const FRAME_INTERVAL = 100;
const TWO_PI = Math.PI * 2;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function getCrop(image, width, height, focal) {
  const imageWidth = image.naturalWidth;
  const imageHeight = image.naturalHeight;
  const scale = Math.max(width / imageWidth, height / imageHeight) * Math.max(1, focal?.zoom || 1);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  const x = clamp(imageWidth * (focal?.x ?? 0.5) - cropWidth / 2, 0, imageWidth - cropWidth);
  const y = clamp(imageHeight * (focal?.y ?? 0.5) - cropHeight / 2, 0, imageHeight - cropHeight);
  return [x, y, cropWidth, cropHeight];
}

function createGlyphField(context, colors, luminance, columns, rows) {
  const { width, height } = context.canvas;
  const cellWidth = width / columns;
  const cellHeight = height / rows;
  const liveCells = [];
  context.font = `600 ${cellHeight * 0.94}px ui-monospace, monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = BACKGROUND;
  context.fillRect(0, 0, width, height);

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = row * columns + column;
      const pixel = index * 4;
      const red = colors[pixel];
      const green = colors[pixel + 1];
      const blue = colors[pixel + 2];
      const brightness = luminance?.[index] ?? (red * 0.299 + green * 0.587 + blue * 0.114) / 255;
      const palette = GLYPHS[Math.min(GLYPHS.length - 1, Math.floor(brightness * GLYPHS.length))];
      const seed = ((column * 73856093) ^ (row * 19349663)) >>> 0;
      const tint = (value) => Math.min(255, Math.round(value * (0.96 + brightness * 0.46) + 46));
      const left = Math.round(column * cellWidth);
      const top = Math.round(row * cellHeight);
      const right = Math.round((column + 1) * cellWidth);
      const bottom = Math.round((row + 1) * cellHeight);
      const cell = {
        left,
        top,
        width: right - left,
        height: bottom - top,
        palette,
        glyphIndex: seed % palette.length,
        ink: `rgb(${tint(red)}, ${tint(green)}, ${tint(blue)})`,
        alpha: 0.36 + brightness * 0.55,
        offset: (seed % 127) / 127,
        wave: column / columns + row / rows * 0.35
      };

      drawCell(context, cell);
      if (seed % 5 === 0 && brightness > 0.09) liveCells.push(cell);
    }
  }
  context.globalAlpha = 1;
  return liveCells;
}

function drawCell(context, cell, elapsed) {
  let glyphIndex = cell.glyphIndex;
  let alpha = cell.alpha;
  if (elapsed !== undefined) {
    const localPulse = (1 + Math.sin(TWO_PI * (elapsed / 2.6 + cell.offset))) * 0.5;
    const sweep = (1 + Math.sin(TWO_PI * (cell.wave - elapsed / 5.4))) * 0.5;
    alpha = clamp(alpha * (0.8 + localPulse ** 3 * 0.37 + sweep ** 4 * 0.2), 0, 1);
    glyphIndex += Math.floor(elapsed / 1.1 + cell.offset);
  }

  context.fillStyle = cell.ink;
  context.globalAlpha = alpha;
  context.fillText(
    cell.palette[glyphIndex % cell.palette.length],
    cell.left + cell.width / 2,
    cell.top + cell.height / 2,
    cell.width
  );
}

function repaintLiveCells(context, cells, elapsed) {
  for (const cell of cells) {
    context.globalAlpha = 1;
    context.fillStyle = BACKGROUND;
    context.fillRect(cell.left, cell.top, cell.width, cell.height);
    drawCell(context, cell, elapsed);
  }
  context.globalAlpha = 1;
}

export default function PortraitCanvas({ src, image, focal, label, onUnavailable }) {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = canvas?.parentElement;
    const context = canvas?.getContext('2d', { alpha: false });
    const sample = document.createElement('canvas');
    const sampleContext = sample.getContext('2d', { willReadFrequently: true });
    if (!frame || !context || !sampleContext) return undefined;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let cancelled = false;
    let version = 0;
    let resizeRequest = 0;
    let animationRequest = 0;
    let animationTimer;
    let bitmap;
    let lastSize = '';
    let liveCells = [];
    let inView = typeof IntersectionObserver === 'undefined';
    setReady(false);

    const animate = (now) => {
      repaintLiveCells(context, liveCells, now / 1000);
      animationTimer = setTimeout(() => {
        animationRequest = requestAnimationFrame(animate);
      }, FRAME_INTERVAL);
    };

    const syncAnimation = () => {
      clearTimeout(animationTimer);
      cancelAnimationFrame(animationRequest);
      if (motionPreference.matches) {
        repaintLiveCells(context, liveCells);
      } else if (inView && !document.hidden && liveCells.length) {
        animationRequest = requestAnimationFrame(animate);
      }
    };

    const render = async () => {
      if (!bitmap) return;
      const { width, height } = frame.getBoundingClientRect();
      const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
      const size = `${Math.round(width)}:${Math.round(height)}:${pixelRatio}`;
      if (width < 1 || height < 1 || size === lastSize) return;
      lastSize = size;
      const renderVersion = ++version;
      const columns = clamp(Math.round(width / 5.1), 48, 160);
      const rows = Math.max(1, Math.round(height / (width / columns * 1.28)));
      sample.width = columns;
      sample.height = rows;
      sampleContext.drawImage(bitmap, ...getCrop(bitmap, width, height, focal), 0, 0, columns, rows);
      let pixels;
      try {
        pixels = sampleContext.getImageData(0, 0, columns, rows).data;
      } catch {
        if (!cancelled) onUnavailable(src);
        return;
      }

      const processed = await processPortraitPixelsInWorker({
        imgData: pixels,
        boxCols: columns,
        boxRows: rows,
        vignetteStrength: 0.24
      }).catch(() => ({ ok: false }));
      if (cancelled || renderVersion !== version) return;

      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      const colors = processed?.ok ? new Uint8ClampedArray(processed.outRgbaBuffer) : pixels;
      const luminance = processed?.ok ? new Float32Array(processed.outLumBuffer) : null;
      liveCells = createGlyphField(context, colors, luminance, columns, rows);
      setReady(true);
      syncAnimation();
    };

    const onResize = () => {
      cancelAnimationFrame(resizeRequest);
      resizeRequest = requestAnimationFrame(render);
    };
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResize);
    resizeObserver?.observe(frame);
    const intersectionObserver = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncAnimation();
    });
    intersectionObserver?.observe(frame);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', syncAnimation);
    motionPreference.addEventListener('change', syncAnimation);

    (image?.naturalWidth ? Promise.resolve(image) : loadImage(src))
      .then((loaded) => {
        if (cancelled) return;
        bitmap = loaded;
        onResize();
      })
      .catch(() => {
        if (!cancelled) onUnavailable(src);
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(resizeRequest);
      clearTimeout(animationTimer);
      cancelAnimationFrame(animationRequest);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', syncAnimation);
      motionPreference.removeEventListener('change', syncAnimation);
    };
  }, [src, image, focal, onUnavailable]);

  return <canvas ref={canvasRef} role="img" aria-label={label} data-rendered={ready || undefined} />;
}
