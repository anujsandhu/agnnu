import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

const ROOT = process.cwd();
const BRAVE_BIN = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
const OUT_PATH = resolve(ROOT, 'project-intelligence/reports/p3-1-verification.json');
const SOAK_SECONDS = Number(process.env.SOAK_SECONDS || 90);

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function summarize(values) {
  if (!values.length) return { p50: 0, p95: 0, min: 0, max: 0, avg: 0, samples: 0 };
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    min: Number(Math.min(...values).toFixed(2)),
    max: Number(Math.max(...values).toFixed(2)),
    avg: Number((sum / values.length).toFixed(2)),
    samples: values.length
  };
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Set();
  }
  async connect() {
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || 'CDP error'));
        else res(msg.result);
      } else if (msg.method) {
        this.listeners.forEach((fn) => fn(msg));
      }
    });
  }
  onEvent(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res?.exceptionDetails) throw new Error(res.exceptionDetails.text || 'Eval err');
    return res?.result?.value;
  }
  close() { try { this.ws.close(); } catch {} }
}

async function gcAndCounters(client, collectGc = true) {
  if (collectGc) {
    await client.send('HeapProfiler.collectGarbage');
    await new Promise((r) => setTimeout(r, 50));
  }
  const [perf, dom, domLive] = await Promise.all([
    client.send('Performance.getMetrics'),
    client.send('Memory.getDOMCounters'),
    client.evalJs('({ liveDomNodes: document.querySelectorAll("*").length, openDialogs: document.querySelectorAll("[role=\\"dialog\\"]").length })')
  ]);
  const heapUsed = perf.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value || 0;
  const heapTotal = perf.metrics.find((m) => m.name === 'JSHeapTotalSize')?.value || 0;
  return {
    heapUsedMb: Number((heapUsed / (1024 * 1024)).toFixed(2)),
    heapTotalMb: Number((heapTotal / (1024 * 1024)).toFixed(2)),
    nodes: dom.nodes,
    liveDomNodes: domLive?.liveDomNodes ?? 0,
    openDialogs: domLive?.openDialogs ?? 0,
    documents: dom.documents,
    jsEventListeners: dom.jsEventListeners
  };
}

async function launchBrowserAndPreview({ outDir = 'dist', previewPort = 4185, cdpPort = 9239 }) {
  const profileDir = mkdtempSync(resolve(tmpdir(), 'agnnu-p31-ver-'));
  const preview = spawn('npx', ['vite', 'preview', '--outDir', outDir, '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore'
  });
  const baseUrl = `http://127.0.0.1:${previewPort}/`;
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(baseUrl)).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  const brave = spawn(BRAVE_BIN, [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--window-size=412,915',
    'about:blank'
  ], { stdio: 'ignore' });

  let target;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) => r.json());
      target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (target) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  const client = new CdpClient(target.webSocketDebuggerUrl);
  await client.connect();
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Performance.enable');
  await client.send('HeapProfiler.enable');
  await client.send('Network.enable');

  return {
    baseUrl,
    client,
    cleanup: () => {
      client?.close();
      try { brave.kill('SIGTERM'); } catch {}
      try { preview.kill('SIGTERM'); } catch {}
      try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
    }
  };
}

async function verifySentryWithDsn() {
  const tmpBuildDir = mkdtempSync(resolve(tmpdir(), 'agnnu-p31-sentry-dist-'));
  let env;
  try {
    execFileSync('npx', ['vite', 'build', '--outDir', tmpBuildDir], {
      cwd: ROOT,
      env: { ...process.env, VITE_SENTRY_DSN: 'https://publicKeyOnlyTest@o0.ingest.sentry.io/12345' },
      stdio: 'ignore'
    });
    const sentryAssets = readdirSync(resolve(tmpBuildDir, 'assets'));
    const sentryChunkFile = sentryAssets.find((f) => f.startsWith('esm-') && f.endsWith('.js')) || 'esm-missing';

    env = await launchBrowserAndPreview({ outDir: tmpBuildDir, previewPort: 4186, cdpPort: 9240 });
    const { client, baseUrl } = env;
    const reqs = [];
    const errors = [];
    client.onEvent((msg) => {
      if (msg.method === 'Network.requestWillBeSent') {
        reqs.push({
          url: msg.params?.request?.url || '',
          tMs: Math.round(performance.now() - tStart),
          type: msg.params?.type || 'Other',
          id: msg.params.requestId
        });
      } else if (msg.method === 'Network.loadingFinished') {
        const hit = reqs.find((r) => r.id === msg.params.requestId);
        if (hit) hit.encodedBytes = msg.params.encodedDataLength || 0;
      } else if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params?.exceptionDetails?.text || 'RuntimeException');
      }
    });

    await client.send('Network.setCacheDisabled', { cacheDisabled: true });
    const tStart = performance.now();
    await client.send('Page.navigate', { url: `${baseUrl}?sentry_dsn=1` });
    for (let w = 0; w < 60; w++) {
      if (await client.evalJs('document.querySelectorAll("#root > *").length > 0 && document.readyState === "complete"')) break;
      await new Promise((r) => setTimeout(r, 40));
    }
    await new Promise((r) => setTimeout(r, 100));
    const eagerSentryReqs = reqs.filter((r) => r.url.includes(sentryChunkFile)).length;

    // Wait for requestIdleCallback (timeout 2500ms) + lazy Sentry load
    await new Promise((r) => setTimeout(r, 2900));
    const lazySentryReqs = reqs.filter((r) => r.url.includes(sentryChunkFile));

    // Confirm duplicate calls don't re-download or throw
    await new Promise((r) => setTimeout(r, 600));
    const afterWaitSentryReqs = reqs.filter((r) => r.url.includes(sentryChunkFile));

    return {
      sentryChunkFile,
      eagerSentryRequestCountAtMount: eagerSentryReqs,
      lazySentryRequestCountAfterIdle: lazySentryReqs.length,
      totalSentryChunkRequestsAfterWait: afterWaitSentryReqs.length,
      sentryLoadOffsetMs: lazySentryReqs[0]?.tMs ?? null,
      sentryTransferredBytes: lazySentryReqs[0]?.encodedBytes ?? 0,
      consoleErrorsCount: errors.length
    };
  } finally {
    env?.cleanup?.();
    try { rmSync(tmpBuildDir, { recursive: true, force: true }); } catch {}
  }
}

async function main() {
  if (!existsSync(BRAVE_BIN)) throw new Error('Brave binary missing');
  const distAssets = readdirSync(resolve(ROOT, 'dist/assets'));
  const sentryChunkFile = distAssets.find((f) => f.startsWith('esm-') && f.endsWith('.js')) || 'esm-not-found';

  // 1. Verify Sentry DSN-configured isolated build behavior
  const sentryWithDsn = await verifySentryWithDsn();

  // 2. Main production dist/ verification (No-DSN Sentry + 20 cold starts + lifecycle + 10 rounds + Soak)
  const env = await launchBrowserAndPreview({ outDir: 'dist', previewPort: 4185, cdpPort: 9239 });
  const { client, baseUrl } = env;

  try {
    const reqs = [];
    const errors = [];
    let recordingNet = false;
    client.onEvent((msg) => {
      if (msg.method === 'Network.requestWillBeSent' && recordingNet) {
        reqs.push({
          url: msg.params?.request?.url || '',
          type: msg.params?.type || 'Other',
          id: msg.params.requestId
        });
      } else if (msg.method === 'Network.loadingFinished' && recordingNet) {
        const hit = reqs.find((r) => r.id === msg.params.requestId);
        if (hit) hit.encodedBytes = msg.params.encodedDataLength || 0;
      } else if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params?.exceptionDetails?.text || 'RuntimeException');
      }
    });

    await client.send('Network.setCacheDisabled', { cacheDisabled: true });
    const coldPreGc = [];
    const coldPostGc = [];
    const coldDom = [];
    const coldListeners = [];
    let initialNoDsnNet = null;

    for (let i = 0; i < 20; i++) {
      reqs.length = 0;
      recordingNet = i === 0;
      await client.send('Network.clearBrowserCache');
      await client.send('Page.navigate', { url: `${baseUrl}?p31_fixed=${i}` });
      for (let w = 0; w < 60; w++) {
        if (await client.evalJs('document.querySelectorAll("#root > *").length > 0 && document.readyState === "complete"')) break;
        await new Promise((r) => setTimeout(r, 40));
      }
      await new Promise((r) => setTimeout(r, 150));

      if (i === 0) {
        // Wait past idle timeout (2500ms) while still watching network
        await new Promise((r) => setTimeout(r, 2700));
        recordingNet = false;
        const jsReqs = reqs.filter((r) => r.type === 'Script' || r.url.endsWith('.js'));
        const sentryReqs = reqs.filter((r) => r.url.includes(sentryChunkFile) || /sentry/i.test(r.url));
        initialNoDsnNet = {
          totalRequests: reqs.length,
          jsRequestCount: jsReqs.length,
          jsTransferredBytes: jsReqs.reduce((s, r) => s + (r.encodedBytes || 0), 0),
          sentryChunkFile,
          sentryRequestCount: sentryReqs.length
        };
      } else {
        recordingNet = false;
      }

      const pre = await gcAndCounters(client, false);
      const post = await gcAndCounters(client, true);
      coldPreGc.push(pre.heapUsedMb);
      coldPostGc.push(post.heapUsedMb);
      coldDom.push(post.nodes);
      coldListeners.push(post.jsEventListeners);
    }

    // Unlock dashboard & wait for idle preloader (Study, Album, Daily, PortraitCanvas, ProfileSettings)
    await client.send('Network.setCacheDisabled', { cacheDisabled: false });
    await client.evalJs(`(() => {
      localStorage.setItem('anvesha_unlock_session_v1', JSON.stringify({ unlockedAt: Date.now(), bio: false }));
      localStorage.setItem('anvesha_proc_unlocked_v1', '1');
      localStorage.setItem('anvesha_app_lock_hash_v1', 'pbkdf2_v1$100000$test$test');
      localStorage.setItem('anvesha_active_partner_v1', 'anuj');
      localStorage.setItem('anvesha_paired_once_v1', '1');
      localStorage.setItem('anvesha_study_tour_seen_v1_anuj', '1');
    })()`);

    reqs.length = 0;
    recordingNet = true;
    await client.send('Page.reload', { ignoreCache: false });
    // Wait 1.5s so scheduleIdle preloads all tab chunks including StudyTabView
    await new Promise((r) => setTimeout(r, 1500));

    await client.evalJs(`(() => {
      window.__p31Obs = { longTasks: [], cls: 0 };
      if (typeof PerformanceObserver !== 'undefined') {
        try {
          new PerformanceObserver((l) => {
            for (const e of l.getEntries()) window.__p31Obs.longTasks.push(Number(e.duration.toFixed(2)));
          }).observe({ type: 'longtask', buffered: false });
        } catch {}
        try {
          new PerformanceObserver((l) => {
            for (const e of l.getEntries()) if (!e.hadRecentInput) window.__p31Obs.cls += e.value;
          }).observe({ type: 'layout-shift', buffered: false });
        } catch {}
      }
    })()`);

    const clickNav = async (label, waitMs = 350) => {
      await client.evalJs(`Array.from(document.querySelectorAll('nav button')).find(b => b.textContent?.includes(${JSON.stringify(label)}))?.click()`);
      await new Promise((r) => setTimeout(r, waitMs));
    };

    const lcStartup = await gcAndCounters(client, true);
    await clickNav('Study', 450);
    const lcStudy = await gcAndCounters(client, true);
    await clickNav('Daily', 450);
    const lcDaily = await gcAndCounters(client, true);
    await clickNav('Album', 450);
    const lcAlbum = await gcAndCounters(client, true);

    // Open & close first Album photo tile lightbox
    await client.evalJs(`document.querySelector('.offscreen-card')?.click()`);
    await new Promise((r) => setTimeout(r, 400));
    const lcAlbumModalOpen = await gcAndCounters(client, true);
    await client.evalJs(`document.querySelector('button[aria-label="Close photo"]')?.click()`);
    await new Promise((r) => setTimeout(r, 500));
    const lcAlbumModalClosed = await gcAndCounters(client, true);

    await clickNav('Us', 450);
    const lcReturnUs = await gcAndCounters(client, true);

    // Real WhisperChatModal open & close
    await client.evalJs(`(() => {
      const trigger = Array.from(document.querySelectorAll('[role="button"]')).find(el => /Whisper chat/i.test(el.textContent || ''));
      trigger?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 550));
    const lcWhisperOpen = await gcAndCounters(client, true);
    await client.evalJs(`document.querySelector('[role="dialog"][aria-label="Whisper chat"] button[aria-label="Back to Us"]')?.click()`);
    await new Promise((r) => setTimeout(r, 850));
    const lcWhisperClosed = await gcAndCounters(client, true);

    // Reset observers before 10 repeatable navigation rounds
    await client.evalJs('window.__p31Obs.longTasks = []; window.__p31Obs.cls = 0;');
    const navRounds = [];
    for (let r = 0; r < 10; r++) {
      const res = await client.evalJs(`new Promise((resolve) => {
        const deltas = [];
        let last = performance.now();
        let count = 0;
        const seq = ['Study', 'Daily', 'Album', 'Us'];
        let idx = 0;
        function tick(now) {
          deltas.push(now - last);
          last = now;
          count++;
          if (count % 16 === 10 && idx < seq.length) {
            const label = seq[idx++];
            Array.from(document.querySelectorAll('nav button')).find(b => b.textContent?.includes(label))?.click();
          }
          if (count >= 75) {
            const trimmed = deltas.slice(1);
            const avgDelta = trimmed.reduce((a, b) => a + b, 0) / Math.max(1, trimmed.length);
            const sorted = [...trimmed].sort((a, b) => a - b);
            const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0;
            const dropped = trimmed.filter((d) => d > 20).length;
            resolve({
              avgFps: Number((1000 / Math.max(1, avgDelta)).toFixed(1)),
              p50FrameMs: Number((sorted[Math.floor(sorted.length * 0.5)] || 0).toFixed(2)),
              p95FrameMs: Number(p95.toFixed(2)),
              maxFrameMs: Number((sorted[sorted.length - 1] || 0).toFixed(2)),
              droppedFrames: dropped,
              totalFrames: trimmed.length
            });
            return;
          }
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      })`);
      navRounds.push(res);
    }
    const navObs = await client.evalJs('window.__p31Obs');

    // Extended sustained Chromium Soak Test (SOAK_SECONDS continuous dense interaction cycles)
    const soakStart = performance.now();
    const soakSamples = [];
    let soakCycles = 0;
    let nextSampleAt = soakStart;
    while ((performance.now() - soakStart) < SOAK_SECONDS * 1000) {
      await clickNav('Study', 180);
      await client.evalJs(`Array.from(document.querySelectorAll('button')).find(b => /Start Focus|Pause/i.test(b.textContent || ''))?.click()`);
      await new Promise((r) => setTimeout(r, 120));
      await clickNav('Album', 180);
      await client.evalJs(`document.querySelector('.offscreen-card')?.click()`);
      await new Promise((r) => setTimeout(r, 200));
      await client.evalJs(`document.querySelector('button[aria-label="Close photo"]')?.click()`);
      await new Promise((r) => setTimeout(r, 350));
      await clickNav('Daily', 180);
      await clickNav('Us', 180);
      await client.evalJs(`Array.from(document.querySelectorAll('[role="button"]')).find(el => /Whisper chat/i.test(el.textContent || ''))?.click()`);
      await new Promise((r) => setTimeout(r, 320));
      await client.evalJs(`document.querySelector('[role="dialog"][aria-label="Whisper chat"] button[aria-label="Back to Us"]')?.click()`);
      await new Promise((r) => setTimeout(r, 750));
      soakCycles += 1;

      if (performance.now() >= nextSampleAt) {
        const elapsedSec = Math.round((performance.now() - soakStart) / 1000);
        const postGc = await gcAndCounters(client, true);
        soakSamples.push({ elapsedSec, cycles: soakCycles, ...postGc });
        nextSampleAt = performance.now() + 15_000;
      }
    }
    const finalSoakSample = await gcAndCounters(client, true);
    soakSamples.push({
      elapsedSec: Math.round((performance.now() - soakStart) / 1000),
      cycles: soakCycles,
      ...finalSoakSample
    });

    recordingNet = false;
    const postUnlockSentryReqs = reqs.filter((r) => r.url.includes(sentryChunkFile) || /sentry/i.test(r.url)).length;

    const result = {
      generatedAt: new Date().toISOString(),
      sentryVerification: {
        noDsn: initialNoDsnNet,
        noDsnPostUnlockSentryRequestCount: postUnlockSentryReqs,
        withDsn: sentryWithDsn,
        consoleErrorsCount: errors.length
      },
      memoryInvestigation: {
        cold20PreGcMb: summarize(coldPreGc),
        cold20PostGcMb: summarize(coldPostGc),
        coldDomNodes: summarize(coldDom),
        coldJsEventListeners: summarize(coldListeners),
        lifecycle: {
          dashboardStartup: lcStartup,
          afterStudy: lcStudy,
          afterDaily: lcDaily,
          afterAlbum: lcAlbum,
          albumModalOpen: lcAlbumModalOpen,
          albumModalClosed: lcAlbumModalClosed,
          afterReturnUs: lcReturnUs,
          whisperModalOpen: lcWhisperOpen,
          whisperModalClosed: lcWhisperClosed
        }
      },
      navigation10RoundsPostFix: {
        rounds: navRounds,
        avgFpsSummary: summarize(navRounds.map((x) => x.avgFps)),
        p95FrameMsSummary: summarize(navRounds.map((x) => x.p95FrameMs)),
        maxFrameMsSummary: summarize(navRounds.map((x) => x.maxFrameMs)),
        totalDroppedFrames: navRounds.reduce((s, x) => s + x.droppedFrames, 0),
        totalSampledFrames: navRounds.reduce((s, x) => s + x.totalFrames, 0),
        longTasksDuring10Rounds: navObs.longTasks,
        clsDuring10Rounds: Number((navObs.cls || 0).toFixed(4))
      },
      chromiumSoak: {
        durationSec: Math.round((performance.now() - soakStart) / 1000),
        totalCycles: soakCycles,
        samples: soakSamples,
        consoleErrorsCount: errors.length
      }
    };

    mkdirSync(resolve(ROOT, 'project-intelligence/reports'), { recursive: true });
    writeFileSync(OUT_PATH, JSON.stringify(result, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify(result, null, 2));
  } finally {
    env.cleanup();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
