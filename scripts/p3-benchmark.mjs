import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const OUT_PATH = resolve(ROOT, 'project-intelligence/reports/p3-benchmark-results.json');
const BRAVE_BIN = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function summarize(values) {
  if (!values.length) return { p50: 0, p95: 0, max: 0, avg: 0, samples: 0 };
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    max: Number(Math.max(...values).toFixed(2)),
    avg: Number((sum / values.length).toFixed(2)),
    samples: values.length
  };
}

function measureBundle() {
  const assetsDir = resolve(ROOT, 'dist/assets');
  if (!existsSync(assetsDir)) return { present: false };
  const files = readdirSync(assetsDir);
  let totalRaw = 0;
  let totalGzip = 0;
  let jsRaw = 0;
  let jsGzip = 0;
  let cssRaw = 0;
  let mediaRaw = 0;
  const topChunks = [];

  for (const name of files) {
    const full = resolve(assetsDir, name);
    const buf = readFileSync(full);
    const raw = buf.length;
    const gz = gzipSync(buf).length;
    totalRaw += raw;
    totalGzip += gz;
    if (name.endsWith('.js')) {
      jsRaw += raw;
      jsGzip += gz;
      topChunks.push({ name, rawKb: Number((raw / 1024).toFixed(2)), gzipKb: Number((gz / 1024).toFixed(2)) });
    } else if (name.endsWith('.css')) {
      cssRaw += raw;
    } else {
      mediaRaw += raw;
    }
  }
  topChunks.sort((a, b) => b.rawKb - a.rawKb);
  return {
    present: true,
    assetCount: files.length,
    totalRawKb: Number((totalRaw / 1024).toFixed(2)),
    totalGzipKb: Number((totalGzip / 1024).toFixed(2)),
    jsRawKb: Number((jsRaw / 1024).toFixed(2)),
    jsGzipKb: Number((jsGzip / 1024).toFixed(2)),
    cssRawKb: Number((cssRaw / 1024).toFixed(2)),
    mediaRawKb: Number((mediaRaw / 1024).toFixed(2)),
    topJsChunks: topChunks.slice(0, 10)
  };
}

async function runMicroBenchmarks() {
  // Install minimal browser globals for app utility/store/offline benchmarks
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear()
  };
  globalThis.sessionStorage = globalThis.localStorage;

  const { mergeCoupleState } = await import(pathToFileURL(resolve(ROOT, 'src/services/firestore.js')).href);
  const { computeStudyStats } = await import(pathToFileURL(resolve(ROOT, 'src/utils/studyStorage.js')).href);
  const { getChatDateGroupKey } = await import(pathToFileURL(resolve(ROOT, 'src/utils/chatPreferences.js')).href);
  const {
    LocalDatabase,
    MemoryDatabaseAdapter,
    MessagingEngine,
    NetworkMonitor,
    CONNECTION_STATE,
    SyncQueue,
    SyncEngine
  } = await import(pathToFileURL(resolve(ROOT, 'src/services/offline/index.js')).href);

  // 1. Chat 1,000-message merge + windowing benchmark
  const messages1k = Array.from({ length: 1000 }, (_, i) => ({
    id: `w-${i}`,
    from: i % 2 === 0 ? 'anuj' : 'anvesha',
    text: `Message payload #${i} missing you today`,
    at: 1700000000000 + i * 60_000,
    createdAt: 1700000000000 + i * 60_000
  }));

  const tChat0 = performance.now();
  const mergedState = mergeCoupleState({ whisperHistory: messages1k }, { secretWhisper: messages1k[999] });
  const slice80 = messages1k.slice(-80);
  const grouped80 = [];
  let prevDay = '';
  for (const m of slice80) {
    const k = getChatDateGroupKey(m.at);
    if (k !== prevDay) {
      prevDay = k;
      grouped80.push({ kind: 'date', key: k });
    }
    grouped80.push({ kind: 'msg', msg: m });
  }
  const chat1kMs = Number((performance.now() - tChat0).toFixed(2));

  // 2. Study 365-day log computation benchmark (1,000 sessions)
  const logs1k = Array.from({ length: 1000 }, (_, i) => {
    const ts = Date.now() - Math.floor(i / 3) * 86_400_000;
    return { id: `l-${i}`, subject: i % 2 === 0 ? 'DSA' : 'DBMS', minutes: 25, dateKey: new Date(ts).toISOString().slice(0, 10), at: ts };
  });
  const tStudy0 = performance.now();
  const studyStats = computeStudyStats({ learningLogs: logs1k, tasks: [], quizResults: [] });
  const study1kMs = Number((performance.now() - tStudy0).toFixed(2));

  // 3. Offline SyncQueue 200-message stress + coalesce benchmark
  const mem = new MemoryDatabaseAdapter();
  LocalDatabase.setAdapter(mem);
  SyncEngine.stop();
  NetworkMonitor.setState(CONNECTION_STATE.OFFLINE);
  const tSync0 = performance.now();
  for (let i = 0; i < 100; i++) {
    await MessagingEngine.sendMessage({ senderId: i % 2 === 0 ? 'anuj' : 'anvesha', text: `Offline stress #${i}` });
  }
  const queued = await SyncQueue.getAll();
  const offline100MsgsMs = Number((performance.now() - tSync0).toFixed(2));

  return {
    chat1kMergeAndWindowMs: chat1kMs,
    chatWindowRenderedEntries: grouped80.length,
    mergedHistoryCap: mergedState.whisperHistory.length,
    study1kStatsMs: study1kMs,
    studyComputedTotalMinutes: studyStats.totalMinutes,
    offline100MsgsEnqueueMs: offline100MsgsMs,
    queuedOpsCount: queued.length
  };
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
  }

  async connect() {
    await new Promise((resolvePromise, reject) => {
      this.ws.addEventListener('open', resolvePromise, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolvePromise, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
        else resolvePromise(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolvePromise, reject) => {
      this.pending.set(id, { resolvePromise, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Runtime exception');
    }
    return res?.result?.value;
  }

  close() {
    try { this.ws.close(); } catch {}
  }
}

async function runChromiumBenchmarks() {
  if (!existsSync(BRAVE_BIN)) {
    return { available: false, reason: 'Chromium/Brave binary not found' };
  }

  const previewPort = 4179;
  const cdpPort = 9233;
  const profileDir = mkdtempSync(resolve(tmpdir(), 'agnnu-p3-cdp-'));

  const preview = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore'
  });

  // Wait for preview HTTP ready
  const baseUrl = `http://127.0.0.1:${previewPort}/`;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(baseUrl);
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }

  const brave = spawn(
    BRAVE_BIN,
    [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--window-size=412,915',
      'about:blank'
    ],
    { stdio: 'ignore' }
  );

  let client = null;
  try {
    let target = null;
    for (let i = 0; i < 40; i++) {
      try {
        const list = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) => r.json());
        target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (target) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!target) throw new Error('Brave CDP target failed to open');

    client = new CdpClient(target.webSocketDebuggerUrl);
    await client.connect();
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Performance.enable');
    await client.send('Network.enable');

    // Measure 10 cold starts (with Network.clearBrowserCache + Storage clear between runs)
    const coldNavMs = [];
    const coldFcpMs = [];
    const coldTtiMs = [];
    const coldHeapMb = [];
    const domNodesList = [];
    const consoleErrors = [];

    client.ws.addEventListener('message', (evt) => {
      try {
        const m = JSON.parse(String(evt.data));
        if (m.method === 'Runtime.exceptionThrown') {
          consoleErrors.push(m.params?.exceptionDetails?.text || 'RuntimeException');
        }
      } catch {}
    });

    for (let i = 0; i < 10; i++) {
      await client.send('Network.clearBrowserCache');
      await client.send('Network.setCacheDisabled', { cacheDisabled: true });
      const navStart = performance.now();
      await client.send('Page.navigate', { url: `${baseUrl}?bench=${i}` });

      // Wait until React mounts #root children
      for (let w = 0; w < 60; w++) {
        const ready = await client.evalJs('document.querySelectorAll("#root > *").length > 0 && document.readyState === "complete"');
        if (ready) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      const wallMs = Number((performance.now() - navStart).toFixed(2));
      await new Promise((r) => setTimeout(r, 150));

      const navMetrics = await client.evalJs(`(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const fcp = performance.getEntriesByName('first-contentful-paint')[0];
        return {
          dclMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
          loadMs: nav ? Math.round(nav.loadEventEnd) : 0,
          fcpMs: fcp ? Math.round(fcp.startTime) : 0,
          domNodes: document.querySelectorAll('*').length
        };
      })()`);

      const cdpPerf = await client.send('Performance.getMetrics');
      const heapMetric = cdpPerf.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value || 0;

      coldNavMs.push(wallMs);
      coldFcpMs.push(navMetrics.fcpMs || wallMs);
      coldTtiMs.push(Math.max(wallMs, navMetrics.loadMs || 0));
      coldHeapMb.push(Number((heapMetric / (1024 * 1024)).toFixed(2)));
      domNodesList.push(navMetrics.domNodes);
    }

    // 1 Warm start (with browser cache enabled)
    await client.send('Network.setCacheDisabled', { cacheDisabled: false });
    const wStart = performance.now();
    await client.send('Page.navigate', { url: `${baseUrl}?bench=warm` });
    for (let w = 0; w < 40; w++) {
      const ready = await client.evalJs('document.querySelectorAll("#root > *").length > 0 && document.readyState === "complete"');
      if (ready) break;
      await new Promise((r) => setTimeout(r, 40));
    }
    const warmStartMs = Number((performance.now() - wStart).toFixed(2));

    // Seed localStorage unlocked state & navigate to dashboard to benchmark live interaction frames
    await client.evalJs(`(() => {
      localStorage.setItem('anvesha_unlock_session_v1', JSON.stringify({ unlockedAt: Date.now(), bio: false }));
      localStorage.setItem('anvesha_proc_unlocked_v1', '1');
      localStorage.setItem('anvesha_app_lock_hash_v1', 'pbkdf2_v1$100000$test$test');
      localStorage.setItem('anvesha_active_partner_v1', 'anuj');
      localStorage.setItem('anvesha_paired_once_v1', '1');
    })()`);
    await client.send('Page.reload', { ignoreCache: false });
    await new Promise((r) => setTimeout(r, 600));

    // Measure rAF frame deltas for 2 seconds across dashboard tabs
    const frameBench = await client.evalJs(`new Promise((resolve) => {
      const deltas = [];
      let last = performance.now();
      let count = 0;
      function step(now) {
        deltas.push(now - last);
        last = now;
        count++;
        if (count === 30) {
          const studyBtn = Array.from(document.querySelectorAll('nav button')).find((b) => b.textContent?.includes('Study'));
          studyBtn?.click();
        } else if (count === 60) {
          const dailyBtn = Array.from(document.querySelectorAll('nav button')).find((b) => b.textContent?.includes('Daily'));
          dailyBtn?.click();
        } else if (count === 90) {
          const albumBtn = Array.from(document.querySelectorAll('nav button')).find((b) => b.textContent?.includes('Album'));
          albumBtn?.click();
        }
        if (count >= 115) {
          const trimmed = deltas.slice(1);
          const avgDelta = trimmed.reduce((a, b) => a + b, 0) / Math.max(1, trimmed.length);
          const sorted = [...trimmed].sort((a, b) => a - b);
          const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0;
          const dropped = trimmed.filter((d) => d > 20).length;
          resolve({
            avgFps: Number((1000 / Math.max(1, avgDelta)).toFixed(1)),
            p50FrameMs: Number((sorted[Math.floor(sorted.length * 0.5)] || 0).toFixed(2)),
            p95FrameMs: Number(p95.toFixed(2)),
            droppedFrames: dropped,
            totalFrames: trimmed.length,
            domNodesUnlocked: document.querySelectorAll('*').length
          });
          return;
        }
        requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    })`);

    return {
      available: true,
      engine: 'Brave/Chromium Headless (412x915 mobile viewport)',
      coldStart: {
        wallMs: summarize(coldNavMs),
        fcpMs: summarize(coldFcpMs),
        ttiMs: summarize(coldTtiMs),
        heapMb: summarize(coldHeapMb),
        domNodes: summarize(domNodesList)
      },
      warmStartMs,
      tabNavigationFrames: frameBench,
      consoleErrorsCount: consoleErrors.length
    };
  } finally {
    client?.close();
    try { brave.kill('SIGTERM'); } catch {}
    try { preview.kill('SIGTERM'); } catch {}
    try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}

async function main() {
  const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
  const bundle = measureBundle();
  const micro = await runMicroBenchmarks();
  const browser = await runChromiumBenchmarks();

  const report = {
    generatedAt: new Date().toISOString(),
    version: pkg.version,
    label: process.argv[2] || 'baseline',
    bundle,
    micro,
    browser
  };

  mkdirSync(resolve(ROOT, 'project-intelligence/reports'), { recursive: true });
  writeFileSync(OUT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
