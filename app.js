(() => {
  'use strict';

  const PORTRAITS = [
    {
      id: 'golden-hour',
      label: 'My favorite view in every light',
      file: '6BC0A6C9-0A2F-4EED-B668-CC75C9598CC9_1_105_c.jpeg',
      focal: { x: 0.47, y: 0.48, zoom: 1.0, portraitAspect: 0.88, vignette: 0.88 }
    },
    {
      id: 'starlight',
      label: 'You feel like home to me',
      file: 'F6CD9F51-7338-4FD8-9527-DC07C913098D_1_105_c.jpeg',
      focal: { x: 0.48, y: 0.47, zoom: 1.0, portraitAspect: 0.84, vignette: 0.88 }
    },
    {
      id: 'braids',
      label: 'Every little thing about you',
      file: '4316140A-7135-4D72-A9FE-65826D973A9C_1_105_c.jpeg',
      focal: { x: 0.53, y: 0.49, zoom: 1.04, portraitAspect: 0.82, vignette: 0.72 }
    },
    {
      id: 'warm-glow',
      label: 'Always my favorite person',
      file: 'E3C859BE-38D0-4CAA-8F1E-9C3F960698A3_1_105_c.jpeg',
      focal: { x: 0.50, y: 0.48, zoom: 1.04, portraitAspect: 0.82, vignette: 0.72 }
    },
    {
      id: 'daydream',
      label: 'The song my heart plays',
      file: '9FA1FFF1-75A8-406F-BD5C-2A57695A122A_1_105_c.jpeg',
      thumbPos: '66% 42%',
      focal: { x: 0.575, y: 0.49, zoom: 1.0, portraitAspect: 0.86, vignette: 0.78 }
    }
  ];

  const ROMANTIC_LINES = [
    'My favorite view in every light',
    'You feel like home to me',
    'Every little thing about you',
    'Always my favorite person',
    'The song my heart plays',
    "Forever isn't long enough",
    'You are my softest place',
    'All my love, always yours',
    'My heart knows your name',
    'Still falling for you',
    'Every moment with you shines',
    'You make the world softer',
    'Right here, always yours',
    'You are my sweetest habit',
    'My peace looks just like you',
    'You own every quiet wish',
    'Loved you then, love you now',
    'Even silence feels warm with you',
    'You are my happiest thought',
    'Every heartbeat spells your name',
    'Just seeing you fixes my day',
    'My favorite chapter starts with you',
    'In every lifetime, I pick you',
    'You make ordinary days feel golden',
    'You are the calm in my storm',
    'No one else comes close to you',
    'Your smile is my favorite sunrise',
    'I still get butterflies for you',
    'Everything is better beside you',
    'You are my once in a lifetime',
    'Held together by loving you',
    'My heart is safest with you',
    'You look like all my prayers',
    'A thousand lifetimes still with you',
    'You turn seconds into memories',
    'Always craving one more minute',
    'My eyes only look for you',
    'You feel like Sunday morning',
    'Every road leads back to you',
    'You are my favorite daydream',
    'Loving you comes so naturally',
    'Still my favorite notification',
    'You glow without even trying',
    'Every version of you is lovely',
    'My heart chose you effortlessly',
    'There is magic in your smile',
    'Just you, always just you',
    'You are worth every single wait',
    'Falling deeper every single day',
    'You make love look effortless',
    'My soul recognized yours first',
    'The best part of my every day',
    'You are my kind of forever',
    'Every laugh of yours stays with me',
    'Nothing shines brighter than you',
    'I love the way you look at me',
    'With you, time feels too short',
    'You are my warmest memory',
    'Always rooting for your smile',
    'My favorite place is near you',
    'You bring light into every room',
    'One glance from you is enough',
    'Still amazed that you are mine',
    'You make my heart feel weightless',
    'I treasure every second with you',
    'Even your shadow feels like home',
    'You are endlessly easy to love',
    'My forever starts in your eyes',
    'Every word of yours means everything',
    'I could look at you forever',
    'You are sweeter than every dream',
    'My heart smiles when you do',
    'Always yours, in every season',
    'You turned my world into warmth',
    'Every detail of you is art',
    'So grateful our paths crossed',
    'You are my favorite reason',
    'No distance dims what I feel',
    'My whole heart belongs to you',
    'You make every day worth waiting',
    'Still smiling just thinking of you',
    'You are the poetry I never wrote',
    'Everything good reminds me of you',
    'A lifetime of us sounds perfect',
    'You are my quiet little miracle',
    'I fall for your eyes every time',
    'With you, nothing feels missing',
    'My heart beats softer near you',
    'You are my favorite kind of light',
    'Every wish I make has you in it',
    'Only you know how my heart sounds',
    'Even in dreams, I find you',
    'You make my life feel complete',
    'Forever grateful for your love',
    'You are the warmth in my winter',
    'Nothing compares to holding you',
    'My happiest place is beside you',
    'You are pure grace and warmth',
    'Every tomorrow looks bright with you',
    'I love you more than yesterday',
    'You are my heart in human form',
    'Always proud to call you mine',
    'You make the smallest moments big',
    'My heart never gets tired of you',
    'You are my sweetest coincidence',
    'Every glance feels brand new',
    'No words match how much I care',
    'You are the light behind my eyes',
    'Always gentle, always you',
    'My heart still races for you',
    'You are all the love I ever wanted',
    'Every day with you is a gift',
    'Yours now, yours always',
    'You are my favorite forever',
    'Simply, endlessly, deeply yours'
  ];

  const PHRASE = 'i love you ';
  const TARGET_COLS_PHONE = 112;
  const TARGET_COLS_DESKTOP = 140;
  const TARGET_COLS_PHONE_EMOJI = 58;
  const TARGET_COLS_DESKTOP_EMOJI = 78;

  const DB_NAME = 'living_portrait_cache_v1';
  const STORE_NAME = 'portraits';
  const LS_FALLBACK_KEY = 'living_portrait_cache_fallback_v1';
  const PROPOSE_DATE_IST_MS = Date.parse('2026-11-18T00:00:00+05:30');

  // DOM refs
  const canvas = document.getElementById('ascii-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const labelEl = document.getElementById('portrait-label');
  const counterEl = document.getElementById('love-counter');
  const dayWrapEl = document.getElementById('day-wrap');
  const dayPopoverEl = document.getElementById('day-popover');
  const popLiveEl = document.getElementById('pop-live');
  const popNoteEl = document.getElementById('pop-note');
  const milestoneBannerEl = document.getElementById('milestone-banner');
  const milestoneTitleEl = document.getElementById('milestone-title');
  const milestoneLineEl = document.getElementById('milestone-line');
  const milestoneCloseEl = document.getElementById('milestone-close');
  const stripEl = document.getElementById('portrait-strip');
  const btnAuto = document.getElementById('btn-auto');
  const iconPause = document.getElementById('icon-pause');
  const iconPlay = document.getElementById('icon-play');
  const btnSave = document.getElementById('btn-save');
  const btnRemove = document.getElementById('btn-remove');
  const fileInput = document.getElementById('file-input');

  const sampleCanvas = document.createElement('canvas');
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  // Single pre-rendered soft shading backdrop canvas (replaces thousands of per-frame fillRect calls)
  const backdropCanvas = document.createElement('canvas');
  const backdropCtx = backdropCanvas.getContext('2d');
  const targetBackdropCanvas = document.createElement('canvas');
  const targetBackdropCtx = targetBackdropCanvas.getContext('2d');

  const FONT_FAMILY = '"SF Mono", "JetBrains Mono", "Fira Code", Menlo, Consolas, monospace';

  let baseHeartCanvas = null;
  const tintedHeartSprites = new Map();

  const state = {
    portraits: [],
    currentIndex: 0,
    motion: 'breathe',
    renderMode: 'phrase',
    autoMorph: true,
    morphActive: false,
    morphStart: 0,
    morphDuration: 1300,
    lastAutoSwitch: performance.now(),
    autoInterval: 9500,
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
    activeCells: [],
    cells: [],
    targetCells: null,
    rainDrops: [],
    ambientDust: [],
    pulses: [],
    pointer: { active: false, x: -9999, y: -9999, vx: 0, vy: 0, lastX: 0, lastY: 0, downTime: 0, moved: false },
    tilt: { x: 0, y: 0 }
  };

  function hash2D(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function compressImageForCache(file) {
    const rawUrl = await readFileAsDataUrl(file);
    const img = await loadImage(rawUrl);
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(iw, ih));
    if (scale >= 1 && rawUrl.length < 400_000) {
      return { src: rawUrl, img };
    }
    const cw = Math.max(1, Math.round(iw * scale));
    const ch = Math.max(1, Math.round(ih * scale));
    const off = document.createElement('canvas');
    off.width = cw;
    off.height = ch;
    const octx = off.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(img, 0, 0, cw, ch);
    const compressedUrl = off.toDataURL('image/jpeg', 0.86);
    const compressedImg = await loadImage(compressedUrl);
    return { src: compressedUrl, img: compressedImg };
  }

  function openCacheDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function loadCachedPortraits() {
    try {
      const db = await openCacheDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve((req.result || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)));
        req.onerror = () => reject(req.error);
      });
    } catch {
      try {
        return JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]');
      } catch {
        return [];
      }
    }
  }

  async function savePortraitToCache(record) {
    try {
      const db = await openCacheDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      try {
        const list = JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]');
        list.push(record);
        localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(list));
      } catch (err) {
        console.warn('Cache storage full:', err);
      }
    }
  }

  async function deletePortraitFromCache(id) {
    try {
      const db = await openCacheDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      try {
        const list = JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]').filter((p) => p.id !== id);
        localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(list));
      } catch {
        // Ignore storage errors
      }
    }
  }

  // Pre-render a glossy 3D white heart emoji mask once, then cache color-tinted sprites per quantized RGB
  function getBaseHeartCanvas() {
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
  }

  function getTintedHeartSprite(r, g, b, lum) {
    // Boost warmth/brightness slightly so 3D shading reads clearly on black OLED
    const gain = 0.42 + Math.pow(lum, 0.9) * 0.78;
    const qr = clamp(Math.round((r * gain) / 16) * 16, 0, 255);
    const qg = clamp(Math.round((g * gain) / 16) * 16, 0, 255);
    const qb = clamp(Math.round((b * gain) / 16) * 16, 0, 255);
    const key = (qr << 16) | (qg << 8) | qb;

    let cached = tintedHeartSprites.get(key);
    if (cached) return cached;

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
  }

  async function initPortraits() {
    const embedded = window.EMBEDDED_PORTRAITS || {};
    const builtIn = await Promise.all(
      PORTRAITS.map(async (p) => {
        const src = embedded[p.file] || p.file;
        const img = await loadImage(src);
        return { ...p, src, img, isCustom: false };
      })
    );

    const cachedRaw = await loadCachedPortraits();
    const cached = [];
    for (const item of cachedRaw) {
      try {
        const img = await loadImage(item.src);
        cached.push({
          id: item.id,
          label: item.label || ROMANTIC_LINES[0],
          src: item.src,
          img,
          isCustom: true,
          focal: { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
        });
      } catch {
        // Skip corrupted cache entries
      }
    }

    state.portraits = [...builtIn, ...cached];
    renderPortraitStrip();
    updatePortraitHeader(0);
  }

  function renderPortraitStrip() {
    stripEl.innerHTML = '';
    state.portraits.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb-btn' + (idx === state.currentIndex ? ' active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-label', p.label);
      btn.setAttribute('aria-selected', idx === state.currentIndex ? 'true' : 'false');
      const img = document.createElement('img');
      img.src = p.src;
      img.alt = p.label;
      if (p.thumbPos) {
        img.style.objectPosition = p.thumbPos;
      }
      btn.appendChild(img);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        switchToPortrait(idx);
      });
      stripEl.appendChild(btn);
    });
  }

  let currentLineIdx = 0;

  function pickRandomLineIdx() {
    if (ROMANTIC_LINES.length <= 1) return 0;
    let next = Math.floor(Math.random() * ROMANTIC_LINES.length);
    if (next === currentLineIdx) {
      next = (next + 1 + Math.floor(Math.random() * (ROMANTIC_LINES.length - 1))) % ROMANTIC_LINES.length;
    }
    return next;
  }

  function showRandomRomanticLine(animate = true) {
    if (!labelEl) return;
    currentLineIdx = pickRandomLineIdx();
    const nextText = ROMANTIC_LINES[currentLineIdx];
    if (!animate) {
      labelEl.textContent = nextText;
      return;
    }
    labelEl.classList.add('fading');
    setTimeout(() => {
      labelEl.textContent = nextText;
      labelEl.classList.remove('fading');
    }, 280);
  }

  function updatePortraitHeader(idx) {
    const p = state.portraits[idx];
    if (!p) return;
    btnRemove.classList.toggle('hidden', !p.isCustom);
    const thumbs = stripEl.querySelectorAll('.thumb-btn');
    thumbs.forEach((el, i) => {
      el.classList.toggle('active', i === idx);
      el.setAttribute('aria-selected', i === idx ? 'true' : 'false');
    });
  }

  function computeGridMetrics() {
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    // Cap DPR at 2 for crisp rendering and consistent 60fps on mobile devices
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;

    const isMobile = state.width < 640;
    const isEmoji = state.renderMode === 'emoji';
    const targetCols = isEmoji
      ? (isMobile ? TARGET_COLS_PHONE_EMOJI : TARGET_COLS_DESKTOP_EMOJI)
      : (isMobile ? TARGET_COLS_PHONE : TARGET_COLS_DESKTOP);
    const effectiveW = isMobile ? state.width : Math.min(state.width, Math.round(state.height * 0.68));
    const rawCellW = effectiveW / targetCols;

    if (isEmoji) {
      state.cellW = rawCellW;
      state.cellH = rawCellW;
    } else {
      const fontSize = Math.max(4.4, rawCellW * 1.62);
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.font = `600 ${fontSize.toFixed(2)}px ${FONT_FAMILY}`;
      const measuredW = ctx.measureText('M').width || rawCellW;

      state.cellW = measuredW;
      state.cellH = fontSize * 1.04;
      state.fontSpec = `600 ${fontSize.toFixed(2)}px ${FONT_FAMILY}`;
      state.fontLight = `400 ${fontSize.toFixed(2)}px ${FONT_FAMILY}`;
    }

    state.cols = Math.max(32, Math.floor(state.width / state.cellW));
    state.rows = Math.max(40, Math.floor(state.height / state.cellH));

    initRainAndDust();
  }

  function initRainAndDust() {
    state.rainDrops = new Array(state.cols).fill(0).map(() => ({
      y: Math.random() * state.rows,
      speed: 14 + Math.random() * 24,
      len: 7 + Math.floor(Math.random() * 14)
    }));

    const dustChars = 'iloveyou';
    const dustCount = Math.min(48, Math.floor((state.cols * state.rows) / 170));
    state.ambientDust = new Array(dustCount).fill(0).map((_, idx) => ({
      x: Math.random() * state.width,
      y: Math.random() * state.height,
      vy: -6 - Math.random() * 14,
      vx: (Math.random() - 0.5) * 6,
      phase: Math.random() * Math.PI * 2,
      glyph: state.renderMode === 'emoji' ? '🤍' : dustChars[idx % dustChars.length]
    }));
  }

  function buildNaturalColorStr(lum, r, g, b) {
    const gain = 0.36 + Math.pow(lum, 0.95) * 0.86;
    const cr = clamp(Math.round(r * gain), 0, 255);
    const cg = clamp(Math.round(g * gain), 0, 255);
    const cb = clamp(Math.round(b * gain), 0, 255);
    return `rgb(${cr},${cg},${cb})`;
  }

  function samplePortrait(portrait, destBackdropCanvas, destBackdropCtx) {
    const { cols, rows, cellW, cellH } = state;
    const img = portrait.img;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const focal = portrait.focal || { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.74 };

    const totalW = cols * cellW;
    const totalH = rows * cellH;
    const screenAspect = totalW / totalH;

    let boxCols = cols;
    let boxRows = rows;
    let offsetCol = 0;
    let offsetRow = 0;

    if (screenAspect < 0.72) {
      const targetBoxAspect = (focal.portraitAspect || 0.82) * 0.9;
      const boxW = totalW * 0.98;
      const boxH = Math.min(totalH * 0.65, boxW / targetBoxAspect);
      boxCols = Math.max(20, Math.round(boxW / cellW));
      boxRows = Math.max(20, Math.round(boxH / cellH));
      offsetCol = Math.floor((cols - boxCols) / 2);
      offsetRow = Math.floor((rows - boxRows) * 0.38);
    } else {
      const targetBoxAspect = focal.portraitAspect || 0.82;
      const boxH = totalH * 0.70;
      const boxW = Math.min(totalW * 0.92, boxH * targetBoxAspect);
      boxCols = Math.max(20, Math.round(boxW / cellW));
      boxRows = Math.max(20, Math.round(boxH / cellH));
      offsetCol = Math.floor((cols - boxCols) / 2);
      offsetRow = Math.floor((rows - boxRows) * 0.36);
    }

    const startX = (state.width - cols * cellW) * 0.5;
    const startY = (state.height - rows * cellH) * 0.5;
    const boxRect = {
      x: startX + offsetCol * cellW,
      y: startY + offsetRow * cellH,
      w: boxCols * cellW,
      h: boxRows * cellH
    };

    const boxPixelAspect = (boxCols * cellW) / (boxRows * cellH);
    let sw, sh;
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

    // Prepare soft-shaded backdrop ImageData so we draw it in 1 GPU drawImage call per frame
    destBackdropCanvas.width = boxCols;
    destBackdropCanvas.height = boxRows;
    const backImg = destBackdropCtx.createImageData(boxCols, boxRows);
    const backData = backImg.data;

    const cells = new Array(cols * rows);
    const isEmoji = state.renderMode === 'emoji';
    const vignetteStrength = focal.vignette ?? 0.76;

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
            lum: 0, r: 0, g: 0, b: 0, mask: 0, color: '#000', emojiSprite: null,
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

        // Fill soft backdrop pixel with vignette mask applied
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
          r,
          g,
          b,
          mask,
          color: lum > 0.025 ? buildNaturalColorStr(lum, r, g, b) : '#000',
          emojiSprite: (isEmoji && lum > 0.025) ? getTintedHeartSprite(r, g, b, lum) : null,
          ch: PHRASE[(col + row * 4) % PHRASE.length],
          phase: hash2D(col, row)
        };
      }
    }

    destBackdropCtx.putImageData(backImg, 0, 0);
    return { cells, boxRect };
  }

  function rebuildActiveIndices() {
    state.activeCells = [];
    for (let i = 0; i < state.cells.length; i++) {
      const c = state.cells[i];
      const t = state.targetCells ? state.targetCells[i] : null;
      if (c.lum > 0.025 || c.mask > 0.05 || (t && (t.lum > 0.025 || t.mask > 0.05))) {
        state.activeCells.push(i);
      }
    }
  }

  function loadCurrentPortrait(immediate = true) {
    const p = state.portraits[state.currentIndex];
    if (!p) return;
    if (immediate || state.cells.length !== state.cols * state.rows) {
      const res = samplePortrait(p, backdropCanvas, backdropCtx);
      state.cells = res.cells;
      state.boxRect = res.boxRect;
      state.targetCells = null;
      state.morphActive = false;
      rebuildActiveIndices();
    } else {
      const res = samplePortrait(p, targetBackdropCanvas, targetBackdropCtx);
      state.targetCells = res.cells;
      state.targetBoxRect = res.boxRect;
      state.morphActive = true;
      state.morphStart = performance.now();
      rebuildActiveIndices();
    }
  }

  function switchToPortrait(idx) {
    if (!state.portraits.length) return;
    const wrapped = (idx + state.portraits.length) % state.portraits.length;
    if (wrapped === state.currentIndex && !state.morphActive) return;
    state.currentIndex = wrapped;
    state.lastAutoSwitch = performance.now();
    updatePortraitHeader(wrapped);
    loadCurrentPortrait(false);
  }

  function renderFrame(now) {
    requestAnimationFrame(renderFrame);

    const t = now * 0.001;
    const phraseLen = PHRASE.length;
    const isEmojiMode = state.renderMode === 'emoji';

    if (state.autoMorph && state.portraits.length > 1 && !state.morphActive) {
      if (now - state.lastAutoSwitch > state.autoInterval) {
        switchToPortrait(state.currentIndex + 1);
      }
    }

    let morphGlobal = 0;
    if (state.morphActive && state.targetCells) {
      morphGlobal = clamp((now - state.morphStart) / state.morphDuration, 0, 1);
      if (morphGlobal >= 1) {
        for (let i = 0; i < state.cells.length; i++) {
          const tc = state.targetCells[i];
          const sc = state.cells[i];
          sc.lum = tc.lum;
          sc.r = tc.r;
          sc.g = tc.g;
          sc.b = tc.b;
          sc.mask = tc.mask;
          sc.color = tc.color;
          sc.emojiSprite = tc.emojiSprite;
        }
        backdropCanvas.width = targetBackdropCanvas.width;
        backdropCanvas.height = targetBackdropCanvas.height;
        backdropCtx.drawImage(targetBackdropCanvas, 0, 0);
        state.boxRect = state.targetBoxRect;
        state.targetCells = null;
        state.morphActive = false;
        rebuildActiveIndices();
      }
    }

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, state.width, state.height);

    const isRain = state.motion === 'rain';
    if (isRain) {
      for (let c = 0; c < state.rainDrops.length; c++) {
        const drop = state.rainDrops[c];
        drop.y += drop.speed * 0.016;
        if (drop.y - drop.len > state.rows) {
          drop.y = -Math.random() * 14;
          drop.speed = 14 + Math.random() * 26;
        }
      }
    }

    for (let i = state.pulses.length - 1; i >= 0; i--) {
      if (now - state.pulses[i].start > 1600) {
        state.pulses.splice(i, 1);
      }
    }

    const breathWave = Math.sin(t * 1.35);
    const breathScale = state.motion === 'breathe' ? 1 + breathWave * 0.011 : 1 + breathWave * 0.004;
    const centerX = state.width * 0.5;
    const centerY = state.height * 0.39;
    const pointerRadius = Math.min(state.width, state.height) * 0.24;

    // 1 single GPU drawImage call renders smooth facial backdrop shading (zero per-cell fillRect overhead!)
    if (state.boxRect.w > 0 && state.motion !== 'particles') {
      ctx.save();
      ctx.translate(centerX + state.tilt.x * 0.7, centerY + state.tilt.y * 0.7);
      ctx.scale(breathScale, breathScale);
      ctx.translate(-centerX, -centerY);
      ctx.imageSmoothingEnabled = true;

      const baseAlpha = isEmojiMode ? 0.38 : 0.28;
      if (state.morphActive && state.targetCells) {
        ctx.globalAlpha = baseAlpha * (1 - morphGlobal);
        ctx.drawImage(backdropCanvas, state.boxRect.x, state.boxRect.y, state.boxRect.w, state.boxRect.h);
        ctx.globalAlpha = baseAlpha * morphGlobal;
        ctx.drawImage(targetBackdropCanvas, state.targetBoxRect.x, state.targetBoxRect.y, state.targetBoxRect.w, state.targetBoxRect.h);
      } else {
        ctx.globalAlpha = baseAlpha;
        ctx.drawImage(backdropCanvas, state.boxRect.x, state.boxRect.y, state.boxRect.w, state.boxRect.h);
      }
      ctx.restore();
    }

    if (!isEmojiMode) {
      ctx.font = state.fontSpec;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    }

    const cells = state.cells;
    const targets = state.targetCells;
    const activeIndices = state.activeCells;
    const cols = state.cols;
    const rows = state.rows;
    const halfCellW = state.cellW * 0.54;
    const halfCellH = state.cellH * 0.54;
    const emojiDrawSize = state.cellW * 1.08;
    const hasPointer = state.pointer.active;
    const hasPulses = state.pulses.length > 0;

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
        const drop = state.rainDrops[cell.col];
        const distBehind = drop.y - cell.row;
        if (distBehind >= 0 && distBehind < drop.len) {
          rainBoost = (1 - distBehind / drop.len) * 0.55;
        }
      }

      if (lum < 0.025 && rainBoost < 0.05 && morphSpark < 0.05) {
        cell.ox *= 0.88;
        cell.oy *= 0.88;
        continue;
      }

      const dxC = cell.baseX - centerX;
      const dyC = cell.baseY - centerY;
      let drawX = centerX + dxC * breathScale + state.tilt.x * (0.4 + lum * 0.6);
      let drawY = centerY + dyC * breathScale + state.tilt.y * (0.4 + lum * 0.6);

      let touchBoost = 0;
      if (hasPointer) {
        const pdx = drawX - state.pointer.x;
        const pdy = drawY - state.pointer.y;
        const pdist = Math.hypot(pdx, pdy);
        if (pdist < pointerRadius && pdist > 0.001) {
          const influence = 1 - pdist / pointerRadius;
          const force = influence * influence;
          touchBoost = force * 0.34;
          const push = state.motion === 'particles' ? 14 : 5.5;
          cell.vx += (pdx / pdist) * force * push * 0.28 + state.pointer.vx * force * 0.08;
          cell.vy += (pdy / pdist) * force * push * 0.28 + state.pointer.vy * force * 0.08;
        }
      }

      let pulseBoost = 0;
      if (hasPulses) {
        for (let p = 0; p < state.pulses.length; p++) {
          const pulse = state.pulses[p];
          const age = (now - pulse.start) * 0.001;
          const ringR = age * Math.max(state.width, state.height) * 0.65;
          const dist = Math.hypot(drawX - pulse.x, drawY - pulse.y);
          const band = Math.max(0, 1 - Math.abs(dist - ringR) / 44);
          if (band > 0) {
            const fade = Math.max(0, 1 - age / 1.5);
            pulseBoost += band * fade * 0.42;
            if (dist > 0.01) {
              cell.vx += ((drawX - pulse.x) / dist) * band * fade * 1.4;
              cell.vy += ((drawY - pulse.y) / dist) * band * fade * 1.4;
            }
          }
        }
      }

      if (state.motion === 'particles') {
        const driftX = Math.sin(t * 1.4 + cell.phase * 12 + cell.row * 0.11) * 1.4 * (1 - lum * 0.6);
        const driftY = Math.cos(t * 1.2 + cell.phase * 9 + cell.col * 0.13) * 1.4 * (1 - lum * 0.6);
        cell.vx += (driftX - cell.ox) * 0.085;
        cell.vy += (driftY - cell.oy) * 0.085;
        cell.vx *= 0.82;
        cell.vy *= 0.82;
      } else {
        cell.vx += -cell.ox * 0.14;
        cell.vy += -cell.oy * 0.14;
        cell.vx *= 0.76;
        cell.vy *= 0.76;
      }

      cell.ox += cell.vx;
      cell.oy += cell.vy;
      drawX += cell.ox;
      drawY += cell.oy;

      let shimmer = 0;
      const wordIndex = Math.floor((cell.col + cell.row * 4) / phraseLen);
      if (state.motion === 'breathe') {
        shimmer = Math.sin(t * 2.1 + wordIndex * 0.9 + cell.row * 0.15) * 0.05;
      } else if (state.motion === 'shimmer') {
        const wave = Math.sin(t * 2.1 - (cell.col + cell.row) * 0.08);
        const twinkle = Math.pow(Math.max(0, Math.sin(t * 3.4 + wordIndex * 1.7 + cell.row * 0.5)), 5);
        shimmer = wave * 0.07 + twinkle * 0.25;
      } else if (state.motion === 'rain') {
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

    // Floating ambient letters / emojis in margins
    ctx.font = state.fontLight;
    ctx.fillStyle = 'rgba(255, 226, 214, 0.28)';
    for (let i = 0; i < state.ambientDust.length; i++) {
      const d = state.ambientDust[i];
      d.y += d.vy * 0.016;
      d.x += (d.vx + Math.sin(t + d.phase) * 4) * 0.016;
      if (d.y < -12) {
        d.y = state.height + 10;
        d.x = Math.random() * state.width;
      }
      ctx.globalAlpha = 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(t * 1.8 + d.phase));
      if (isEmojiMode) {
        const baseHeart = getBaseHeartCanvas();
        ctx.drawImage(baseHeart, d.x - 5, d.y - 5, 10, 10);
      } else {
        ctx.fillText(d.glyph, d.x, d.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    state.pointer.active = true;
    state.pointer.x = e.clientX;
    state.pointer.y = e.clientY;
    state.pointer.lastX = e.clientX;
    state.pointer.lastY = e.clientY;
    state.pointer.vx = 0;
    state.pointer.vy = 0;
    state.pointer.downTime = performance.now();
    state.pointer.moved = false;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.pointer.active && e.pointerType === 'touch') return;
    const dx = e.clientX - state.pointer.lastX;
    const dy = e.clientY - state.pointer.lastY;
    if (Math.hypot(dx, dy) > 4) state.pointer.moved = true;
    state.pointer.vx = clamp(dx, -24, 24);
    state.pointer.vy = clamp(dy, -24, 24);
    state.pointer.lastX = e.clientX;
    state.pointer.lastY = e.clientY;
    state.pointer.x = e.clientX;
    state.pointer.y = e.clientY;
    if (e.pointerType !== 'touch') {
      state.pointer.active = true;
    }
  });

  function endPointer(e) {
    const now = performance.now();
    const wasTap = !state.pointer.moved && now - state.pointer.downTime < 280;
    if (wasTap) {
      state.pulses.push({ x: e.clientX, y: e.clientY, start: now });
    }
    if (e.pointerType === 'touch') {
      state.pointer.active = false;
    }
    state.pointer.vx = 0;
    state.pointer.vy = 0;
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => {
    state.pointer.active = false;
  });

  window.addEventListener('deviceorientation', (e) => {
    if (typeof e.gamma === 'number' && typeof e.beta === 'number') {
      state.tilt.x = clamp(e.gamma / 30, -1, 1) * 5;
      state.tilt.y = clamp((e.beta - 45) / 30, -1, 1) * 5;
    }
  });

  function haptic(ms = 8) {
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch {}
    }
  }

  document.getElementById('motion-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-motion]');
    if (!btn) return;
    haptic(6);
    state.motion = btn.dataset.motion;
    document.querySelectorAll('#motion-chips .seg-btn').forEach((c) => c.classList.toggle('active', c === btn));
  });

  document.getElementById('mode-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (!btn) return;
    const nextMode = btn.dataset.mode;
    if (nextMode === state.renderMode) return;
    haptic(8);
    state.renderMode = nextMode;
    document.querySelectorAll('#mode-chips .mode-btn').forEach((c) => c.classList.toggle('active', c === btn));
    computeGridMetrics();
    loadCurrentPortrait(true);
  });

  btnAuto.addEventListener('click', () => {
    haptic(8);
    state.autoMorph = !state.autoMorph;
    state.lastAutoSwitch = performance.now();
    btnAuto.classList.toggle('active', state.autoMorph);
    btnAuto.title = state.autoMorph ? 'Pause auto-cycle' : 'Play auto-cycle';
    if (iconPause && iconPlay) {
      iconPause.classList.toggle('hidden', !state.autoMorph);
      iconPlay.classList.toggle('hidden', state.autoMorph);
    }
  });

  btnSave.addEventListener('click', async () => {
    haptic(10);
    const p = state.portraits[state.currentIndex];
    const filename = `iloveyou-${p ? p.id : 'portrait'}.png`;
    // Prefer native iOS/Android Share Sheet when supported, fall back to direct download
    if (navigator.canShare && canvas.toBlob) {
      try {
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
        if (blob) {
          const file = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: 'I Love You' });
            return;
          }
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    link.click();
  });

  // Swipe left/right on bottom console to step through portraits smoothly
  const consoleEl = document.querySelector('.console');
  if (consoleEl) {
    let swipeStartX = 0;
    let swipeStartY = 0;
    consoleEl.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        swipeStartX = e.touches[0].clientX;
        swipeStartY = e.touches[0].clientY;
      }
    }, { passive: true });
    consoleEl.addEventListener('touchend', (e) => {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - swipeStartX;
      const dy = e.changedTouches[0].clientY - swipeStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        haptic(8);
        switchToPortrait(state.currentIndex + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
  }

  btnRemove.addEventListener('click', async () => {
    const p = state.portraits[state.currentIndex];
    if (!p || !p.isCustom) return;
    await deletePortraitFromCache(p.id);
    state.portraits.splice(state.currentIndex, 1);
    const nextIdx = Math.max(0, Math.min(state.currentIndex, state.portraits.length - 1));
    state.currentIndex = nextIdx;
    renderPortraitStrip();
    updatePortraitHeader(nextIdx);
    loadCurrentPortrait(false);
  });

  fileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const firstNewIdx = state.portraits.length;
    for (const file of files) {
      try {
        const { src, img } = await compressImageForCache(file);
        const romanticLabel = ROMANTIC_LINES[Math.floor(Math.random() * ROMANTIC_LINES.length)];
        const record = {
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: romanticLabel,
          src,
          createdAt: Date.now()
        };
        await savePortraitToCache(record);
        state.portraits.push({
          ...record,
          img,
          isCustom: true,
          focal: { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
        });
      } catch (err) {
        console.error('Failed to load or cache image', err);
      }
    }
    renderPortraitStrip();
    switchToPortrait(firstNewIdx);
    fileInput.value = '';
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      computeGridMetrics();
      loadCurrentPortrait(true);
    }, 120);
  });

  function formatOrdinal(n) {
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
    switch (n % 10) {
      case 1: return `${n}st`;
      case 2: return `${n}nd`;
      case 3: return `${n}rd`;
      default: return `${n}th`;
    }
  }

  function setDayPopoverOpen(open) {
    if (!dayWrapEl || !counterEl || !dayPopoverEl) return;
    dayWrapEl.classList.toggle('open', open);
    counterEl.setAttribute('aria-expanded', open ? 'true' : 'false');
    dayPopoverEl.setAttribute('aria-hidden', open ? 'false' : 'true');
  }

  const YEAR_MILESTONE_LINES = [
    '365 days of choosing you, and a lifetime more to go.',
    'Another whole year of falling deeper in love with you.',
    'Every year with you is my favorite chapter yet.',
    'Years pass, and you are still my favorite hello.'
  ];

  const MONTH_MILESTONE_LINES = [
    'One whole month of loving you, and every moment still feels brand new.',
    'Another month with you, another month I fell even harder.',
    'Every month beside you makes my world softer and warmer.',
    'Still smiling like day one, just loving you even more.',
    'Six months of us, and you still take my breath away.',
    'Month after month, you remain my favorite place to be.'
  ];

  let milestoneDismissedKey = null;

  function getIstMilestone(nowMs = Date.now()) {
    if (nowMs < PROPOSE_DATE_IST_MS) return null;
    // IST is fixed UTC+05:30 with no daylight saving
    const ist = new Date(nowMs + 5.5 * 3600 * 1000);
    const y = ist.getUTCFullYear();
    const m = ist.getUTCMonth() + 1;
    const d = ist.getUTCDate();
    if (d !== 18) return null;

    const totalMonths = (y - 2026) * 12 + (m - 11);
    if (totalMonths < 1) return null;

    const years = Math.floor(totalMonths / 12);
    const remMonths = totalMonths % 12;
    const dateKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    if (remMonths === 0) {
      const ordYear = formatOrdinal(years);
      return {
        key: dateKey,
        badge: `${ordYear} Anniversary`,
        title: `Happy ${ordYear} Anniversary`,
        line: YEAR_MILESTONE_LINES[(years - 1) % YEAR_MILESTONE_LINES.length]
      };
    }

    if (years >= 1) {
      const yLabel = `${years} ${years === 1 ? 'Year' : 'Years'}`;
      const mLabel = `${remMonths} ${remMonths === 1 ? 'Month' : 'Months'}`;
      return {
        key: dateKey,
        badge: `${yLabel} · ${mLabel}`,
        title: `${yLabel} & ${mLabel} Together`,
        line: MONTH_MILESTONE_LINES[totalMonths % MONTH_MILESTONE_LINES.length]
      };
    }

    if (totalMonths === 6) {
      return {
        key: dateKey,
        badge: '6 Months',
        title: 'Happy 6 Months Together',
        line: 'Half a year of us, and you still take my breath away.'
      };
    }

    const mWord = totalMonths === 1 ? 'Month' : 'Months';
    return {
      key: dateKey,
      badge: `${totalMonths} ${mWord}`,
      title: `Happy ${totalMonths} ${mWord} Together`,
      line: totalMonths === 1
        ? MONTH_MILESTONE_LINES[0]
        : MONTH_MILESTONE_LINES[(totalMonths - 1) % MONTH_MILESTONE_LINES.length]
    };
  }

  function updateLoveCounter() {
    if (!counterEl) return;
    const nowMs = Date.now();
    const diffMs = Math.max(0, nowMs - PROPOSE_DATE_IST_MS);
    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    const dayWord = days === 1 ? 'day' : 'days';
    const milestone = getIstMilestone(nowMs);

    counterEl.textContent = milestone
      ? `Day ${formatOrdinal(days)} · ${milestone.badge}`
      : `Day ${formatOrdinal(days)}`;
    counterEl.classList.toggle('milestone', Boolean(milestone));

    if (popLiveEl) {
      popLiveEl.textContent = `${days} ${dayWord} · ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s IST`;
    }
    if (popNoteEl) {
      popNoteEl.textContent = milestone ? milestone.line : 'Counting every moment since then';
    }

    if (milestoneBannerEl && milestoneTitleEl && milestoneLineEl) {
      if (milestone && milestoneDismissedKey !== milestone.key) {
        milestoneTitleEl.textContent = milestone.title;
        milestoneLineEl.textContent = milestone.line;
        milestoneBannerEl.classList.remove('hidden');
      } else {
        milestoneBannerEl.classList.add('hidden');
      }
    }
  }

  if (milestoneCloseEl && milestoneBannerEl) {
    milestoneCloseEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const m = getIstMilestone();
      milestoneDismissedKey = m ? m.key : 'dismissed';
      milestoneBannerEl.classList.add('hidden');
    });
  }

  if (dayWrapEl && counterEl) {
    counterEl.addEventListener('click', (e) => {
      e.stopPropagation();
      setDayPopoverOpen(!dayWrapEl.classList.contains('open'));
    });
    dayWrapEl.addEventListener('mouseenter', () => {
      if (window.matchMedia('(hover: hover)').matches) {
        setDayPopoverOpen(true);
      }
    });
    dayWrapEl.addEventListener('mouseleave', () => {
      if (window.matchMedia('(hover: hover)').matches) {
        setDayPopoverOpen(false);
      }
    });
    document.addEventListener('pointerdown', (e) => {
      if (dayWrapEl.classList.contains('open') && !dayWrapEl.contains(e.target)) {
        setDayPopoverOpen(false);
      }
    });
  }

  (async () => {
    if ('serviceWorker' in navigator && !window.EMBEDDED_PORTRAITS) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    updateLoveCounter();
    setInterval(updateLoveCounter, 1000);
    showRandomRomanticLine(false);
    // Change romantic line randomly every 4.5s (max 5s)
    setInterval(() => showRandomRomanticLine(true), 4500);
    computeGridMetrics();
    await initPortraits();
    loadCurrentPortrait(true);
    document.getElementById('app')?.classList.add('ready');
    requestAnimationFrame(renderFrame);
  })();
})();
