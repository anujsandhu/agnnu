import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

const ROOT = process.cwd();
const BRAVE_BIN = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
const OUT_PATH = resolve(ROOT, 'project-intelligence/reports/p3-1-diagnostics.json');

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

async function getHeapAndCounters(client, collectGc = false) {
  if (collectGc) {
    await client.send('HeapProfiler.collectGarbage');
    await new Promise((r) => setTimeout(r, 40));
  }
  const [perf, dom] = await Promise.all([
    client.send('Performance.getMetrics'),
    client.send('Memory.getDOMCounters')
  ]);
  const heapUsed = perf.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value || 0;
  const heapTotal = perf.metrics.find((m) => m.name === 'JSHeapTotalSize')?.value || 0;
  return {
    heapUsedMb: Number((heapUsed / (1024 * 1024)).toFixed(2)),
    heapTotalMb: Number((heapTotal / (1024 * 1024)).toFixed(2)),
    nodes: dom.nodes,
    documents: dom.documents,
    jsEventListeners: dom.jsEventListeners
  };
}

async function main() {
  if (!existsSync(BRAVE_BIN)) {
    throw new Error('Brave binary missing');
  }

  // Identify exact filename of lazy Sentry chunk in dist/assets
  const distAssets = readdirSync(resolve(ROOT, 'dist/assets'));
  const sentryChunkFile = distAssets.find((f) => f.startsWith('esm-') && f.endsWith('.js')) || 'esm-not-found';

  const previewPort = 4181;
  const cdpPort = 9235;
  const profileDir = mkdtempSync(resolve(tmpdir(), 'agnnu-p31-cdp-'));

  const preview = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore'
  });

  const baseUrl = `http://127.0.0.1:${previewPort}/`;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(baseUrl);
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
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
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!target) throw new Error('CDP target unavailable');

    client = new CdpClient(target.webSocketDebuggerUrl);
    await client.connect();
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Performance.enable');
    await client.send('HeapProfiler.enable');
    await client.send('Network.enable');

    const requests = [];
    const reqUrlById = new Map();
    const consoleErrors = [];
    let recordingNetwork = true;

    client.onEvent((msg) => {
      if (msg.method === 'Network.requestWillBeSent' && recordingNetwork) {
        const url = msg.params?.request?.url || '';
        reqUrlById.set(msg.params.requestId, url);
        requests.push({
          requestId: msg.params.requestId,
          url,
          type: msg.params?.type || 'Other'
        });
      } else if (msg.method === 'Network.loadingFinished' && recordingNetwork) {
        const item = requests.find((r) => r.requestId === msg.params.requestId);
        if (item) {
          item.encodedDataLength = msg.params.encodedDataLength || 0;
        }
      } else if (msg.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(msg.params?.exceptionDetails?.text || 'RuntimeException');
      }
    });

    // 1. P3.1-B: Single clean cold start network inspection + 20 cold starts (with pre-GC & post-GC heap)
    await client.send('Network.clearBrowserCache');
    await client.send('Network.setCacheDisabled', { cacheDisabled: true });

    const preGcHeaps = [];
    const postGcHeaps = [];
    const domNodesCold = [];
    const listenersCold = [];
    let firstColdNetwork = null;

    for (let i = 0; i < 20; i++) {
      requests.length = 0;
      recordingNetwork = i === 0;
      await client.send('Network.clearBrowserCache');
      await client.send('Page.navigate', { url: `${baseUrl}?p31_cold=${i}` });
      for (let w = 0; w < 60; w++) {
        const ready = await client.evalJs('document.querySelectorAll("#root > *").length > 0 && document.readyState === "complete"');
        if (ready) break;
        await new Promise((r) => setTimeout(r, 40));
      }
      await new Promise((r) => setTimeout(r, 150));

      if (i === 0) {
        recordingNetwork = false;
        // Wait briefly past idle timer (2500ms) to prove Sentry still isn't requested when DSN unset
        recordingNetwork = true;
        await new Promise((r) => setTimeout(r, 2700));
        recordingNetwork = false;
        const jsRequests = requests.filter((r) => r.type === 'Script' || r.url.endsWith('.js'));
        const sentryReqs = requests.filter((r) => r.url.includes(sentryChunkFile) || /sentry/i.test(r.url));
        firstColdNetwork = {
          totalRequests: requests.length,
          jsRequestCount: jsRequests.length,
          jsTransferredBytes: jsRequests.reduce((s, r) => s + (r.encodedDataLength || 0), 0),
          sentryChunkFile,
          sentryRequestCount: sentryReqs.length,
          requestedJsFiles: jsRequests.map((r) => r.url.split('/').pop())
        };
      }

      const beforeGc = await getHeapAndCounters(client, false);
      const afterGc = await getHeapAndCounters(client, true);
      preGcHeaps.push(beforeGc.heapUsedMb);
      postGcHeaps.push(afterGc.heapUsedMb);
      domNodesCold.push(afterGc.nodes);
      listenersCold.push(afterGc.jsEventListeners);
    }

    // 2. P3.1-A & P3.1-C: Unlock dashboard, measure heap across visits + 10 navigation rounds FPS
    await client.send('Network.setCacheDisabled', { cacheDisabled: false });
    await client.evalJs(`(() => {
      localStorage.setItem('anvesha_unlock_session_v1', JSON.stringify({ unlockedAt: Date.now(), bio: false }));
      localStorage.setItem('anvesha_proc_unlocked_v1', '1');
      localStorage.setItem('anvesha_app_lock_hash_v1', 'pbkdf2_v1$100000$test$test');
      localStorage.setItem('anvesha_active_partner_v1', 'anuj');
      localStorage.setItem('anvesha_paired_once_v1', '1');
    })()`);

    requests.length = 0;
    recordingNetwork = true;
    await client.send('Page.reload', { ignoreCache: false });
    await new Promise((r) => setTimeout(r, 800));

    // Install longtask & layout-shift observer inside page
    await client.evalJs(`(() => {
      window.__p31Obs = { longTasks: [], cls: 0 };
      if (typeof PerformanceObserver !== 'undefined') {
        try {
          new PerformanceObserver((l) => {
            for (const e of l.getEntries()) window.__p31Obs.longTasks.push(Number(e.duration.toFixed(2)));
          }).observe({ type: 'longtask', buffered: true });
        } catch {}
        try {
          new PerformanceObserver((l) => {
            for (const e of l.getEntries()) if (!e.hadRecentInput) window.__p31Obs.cls += e.value;
          }).observe({ type: 'layout-shift', buffered: true });
        } catch {}
      }
    })()`);

    const heapAfterDashboardStartup = await getHeapAndCounters(client, true);

    const clickTab = async (label) => {
      await client.evalJs(`(() => {
        const btn = Array.from(document.querySelectorAll('nav button')).find((b) => b.textContent?.includes(${JSON.stringify(label)}));
        btn?.click();
      })()`);
      await new Promise((r) => setTimeout(r, 450));
    };

    // Cold tab visit pass (loads lazy chunks)
    await clickTab('Study');
    const heapAfterStudy = await getHeapAndCounters(client, true);
    await clickTab('Daily');
    const heapAfterDaily = await getHeapAndCounters(client, true);
    await clickTab('Album');
    const heapAfterAlbum = await getHeapAndCounters(client, true);
    await clickTab('Us');
    const heapAfterReturnUs = await getHeapAndCounters(client, true);

    // Modal open/close check (Whisper Chat + Profile Settings if button exists)
    await client.evalJs(`(() => {
      const whisperCard = Array.from(document.querySelectorAll('button')).find((b) => /Secret Whisper|Whisper/i.test(b.textContent || ''));
      whisperCard?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 450));
    const heapDuringWhisper = await getHeapAndCounters(client, true);
    await client.evalJs(`(() => {
      const closeBtn = Array.from(document.querySelectorAll('button')).find((b) => /Close/i.test(b.getAttribute('aria-label') || '') || b.querySelector('svg'));
      const modalBtns = Array.from(document.querySelectorAll('[role="dialog"] button, .fixed button'));
      modalBtns[0]?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 350));
    const heapAfterCloseModal = await getHeapAndCounters(client, true);

    // Reset observers before 10 repeatable warm navigation rounds
    await client.evalJs(`(() => {
      window.__p31Obs.longTasks = [];
      window.__p31Obs.cls = 0;
    })()`);

    const roundResults = [];
    const tabsSeq = ['Study', 'Daily', 'Album', 'Us'];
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
            const btn = Array.from(document.querySelectorAll('nav button')).find((b) => b.textContent?.includes(label));
            btn?.click();
          }
          if (count >= 75) {
            const trimmed = deltas.slice(1);
            const avgDelta = trimmed.reduce((a, b) => a + b, 0) / Math.max(1, trimmed.length);
            const sorted = [...trimmed].sort((a, b) => a - b);
            const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0;
            const dropped = trimmed.filter((d) => d > 20).length;
            const maxFrame = sorted[sorted.length - 1] || 0;
            resolve({
              avgFps: Number((1000 / Math.max(1, avgDelta)).toFixed(1)),
              p50FrameMs: Number((sorted[Math.floor(sorted.length * 0.5)] || 0).toFixed(2)),
              p95FrameMs: Number(p95.toFixed(2)),
              maxFrameMs: Number(maxFrame.toFixed(2)),
              droppedFrames: dropped,
              totalFrames: trimmed.length
            });
            return;
          }
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      })`);
      roundResults.push(res);
    }

    const obsSummary = await client.evalJs('window.__p31Obs');
    const heapAfter10Rounds = await getHeapAndCounters(client, true);

    recordingNetwork = false;
    const postUnlockSentryReqs = requests.filter((r) => r.url.includes(sentryChunkFile) || /sentry/i.test(r.url));

    const out = {
      generatedAt: new Date().toISOString(),
      sentryVerification: {
        coldStartNoDsn: firstColdNetwork,
        postUnlockSentryRequestCount: postUnlockSentryReqs.length,
        consoleErrorsCount: consoleErrors.length
      },
      memoryInvestigation: {
        cold20PreGcMb: summarize(preGcHeaps),
        cold20PreGcSeries: preGcHeaps,
        cold20PostGcMb: summarize(postGcHeaps),
        cold20PostGcSeries: postGcHeaps,
        coldDomNodes: summarize(domNodesCold),
        coldJsEventListeners: summarize(listenersCold),
        lifecycle: {
          dashboardStartup: heapAfterDashboardStartup,
          afterStudy: heapAfterStudy,
          afterDaily: heapAfterDaily,
          afterAlbum: heapAfterAlbum,
          afterReturnUs: heapAfterReturnUs,
          duringWhisper: heapDuringWhisper,
          afterCloseModal: heapAfterCloseModal,
          after10NavRounds: heapAfter10Rounds
        }
      },
      navigation10Rounds: {
        rounds: roundResults,
        avgFpsSummary: summarize(roundResults.map((x) => x.avgFps)),
        p95FrameMsSummary: summarize(roundResults.map((x) => x.p95FrameMs)),
        maxFrameMsSummary: summarize(roundResults.map((x) => x.maxFrameMs)),
        totalDroppedFrames: roundResults.reduce((s, x) => s + x.droppedFrames, 0),
        totalSampledFrames: roundResults.reduce((s, x) => s + x.totalFrames, 0),
        longTasksDuring10Rounds: obsSummary.longTasks,
        clsDuring10Rounds: Number((obsSummary.cls || 0).toFixed(4))
      }
    };

    mkdirSync(resolve(ROOT, 'project-intelligence/reports'), { recursive: true });
    writeFileSync(OUT_PATH, JSON.stringify(out, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify(out, null, 2));
  } finally {
    client?.close();
    try { brave.kill('SIGTERM'); } catch {}
    try { preview.kill('SIGTERM'); } catch {}
    try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
