const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'features', label: 'Features' },
  { id: 'security', label: 'Security' },
  { id: 'testing', label: 'Testing' },
  { id: 'dependencies', label: 'Dependencies' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'history', label: 'History' },
  { id: 'activity', label: 'Activity' }
];

const state = {
  tab: 'overview',
  latest: null,
  historyIndex: null,
  selectedHistorySnapshot: null,
  featureFilter: 'ALL',
  busy: false,
  error: ''
};

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function badge(text) {
  const s = String(text || '').toUpperCase();
  let cls = 'b-neutral';
  if (['PASS', 'FIXED', 'IMPLEMENTED', 'SUCCESS', 'COMPLETED'].includes(s)) cls = 'b-pass';
  else if (['FAIL', 'CRITICAL', 'OPEN', 'REOPENED', 'BROKEN', 'FAILED'].includes(s)) cls = 'b-fail';
  else if (['PARTIAL', 'HIGH', 'PARTIALLY IMPLEMENTED', 'WARN', 'PASSED_STUB', 'IN_PROGRESS'].includes(s)) cls = 'b-partial';
  else if (['MEDIUM', 'UNKNOWN', 'IMPLEMENTED BUT UNVERIFIED', 'PLANNED'].includes(s)) cls = 'b-medium';
  return `<span class="badge ${cls}">${esc(text)}</span>`;
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function loadData() {
  try {
    const [latest, historyIndex] = await Promise.all([
      fetchJson('/project-intelligence/api/latest'),
      fetchJson('/project-intelligence/api/history')
    ]);
    state.latest = latest;
    state.historyIndex = historyIndex;
    state.error = '';
  } catch (err) {
    state.error = `Could not load audit JSON: ${err.message}. Run "npm run intelligence:audit" first.`;
  }
  render();
}

async function triggerRefresh(mode) {
  if (state.busy) return;
  state.busy = true;
  render();
  try {
    const res = await fetch(`/project-intelligence/api/refresh?mode=${encodeURIComponent(mode)}`, {
      method: 'POST'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    await loadData();
  } catch (err) {
    state.error = `Refresh failed: ${err.message}`;
  } finally {
    state.busy = false;
    render();
  }
}

function renderOverview(d) {
  const r = d.readiness;
  const m = d.metrics;
  const s = d.security.summary;
  return `
    <div class="grid">
      <div class="card">
        <h3>Readiness Score</h3>
        <div class="kpi">${r.verifiedScorePct}%</div>
        <div class="kpi-sub">${badge(r.verdict)} · ${r.checksVerifiedPct}% verified</div>
      </div>
      <div class="card">
        <h3>Git Revision</h3>
        <div class="kpi"><code>${esc(d.git.shortCommit)}</code></div>
        <div class="kpi-sub">Branch ${esc(d.git.branch)} · Dirty: ${d.git.workingTreeDirty ? 'Yes' : 'No'}</div>
      </div>
      <div class="card">
        <h3>Build Status</h3>
        <div class="kpi">${badge(d.build.status)}</div>
        <div class="kpi-sub">${d.build.durationMs}ms · ${d.build.bundleSizeKb} kB (${d.build.assetCount} assets)</div>
      </div>
      <div class="card">
        <h3>Security Open</h3>
        <div class="kpi">${s.totalOpen} open</div>
        <div class="kpi-sub">${s.critical} Critical · ${s.high} High · ${s.medium} Medium</div>
      </div>
      <div class="card">
        <h3>Testing</h3>
        <div class="kpi">${m.testing.passedTests}/${m.testing.totalTests}</div>
        <div class="kpi-sub">${m.testing.failedTests} failed · ${m.testing.skippedTests} skipped · App coverage 0%</div>
      </div>
      <div class="card">
        <h3>Codebase Scale</h3>
        <div class="kpi">${m.code.totalLinesOfCode.toLocaleString()} LOC</div>
        <div class="kpi-sub">${m.code.totalSourceFiles} modules (${m.code.jsModules} JS/JSX, ${m.code.javaModules} Java)</div>
      </div>
    </div>

    <div class="card">
      <h3>Production Readiness Breakdown (Evidence-Backed)</h3>
      <table>
        <thead><tr><th>Check</th><th>Weight</th><th>Status</th><th>Verification</th><th>Evidence</th></tr></thead>
        <tbody>
          ${r.checks
            .map(
              (c) => `<tr>
                <td><strong>${esc(c.name)}</strong></td>
                <td>${c.weight}%</td>
                <td>${badge(c.status)}</td>
                <td>${esc(c.verificationMethod)}</td>
                <td>${esc(c.evidence)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderArchitecture(d) {
  const a = d.architecture;
  return `
    <div class="card">
      <h3>Architecture Overview</h3>
      <div><strong>Pattern:</strong> ${esc(a.pattern)}</div>
      <div class="arch-box">
        <div class="card">
          <h3>Frontend Layer</h3>
          <div>Components: <strong>${a.layers.frontend.components}</strong></div>
          <div>Services: <strong>${a.layers.frontend.services}</strong> · Utils: <strong>${a.layers.frontend.utils}</strong></div>
          <div>Entry Monolith: <code>src/App.jsx</code> (${a.layers.frontend.entryLines} LOC)</div>
        </div>
        <div class="card">
          <h3>Android Native Layer</h3>
          <div>App ID: <code>${esc(a.layers.androidNative.applicationId)}</code></div>
          <div>SDK Range: <strong>${esc(a.layers.androidNative.sdk)}</strong></div>
          <div>Java Modules: <strong>${a.layers.androidNative.javaModules}</strong></div>
        </div>
        <div class="card">
          <h3>Database & Cloud</h3>
          <div>DB: <strong>${esc(a.layers.database.provider)}</strong></div>
          <div>Custom API Endpoints: <strong>${d.api.customServerApiEndpoints}</strong></div>
          <div>Capacitor Methods: <strong>${d.api.capacitorNativeBridgeMethods.length}</strong></div>
        </div>
      </div>
      <h3 style="margin-top:18px;">Observed Architectural Risks</h3>
      <table>
        <thead><tr><th>ID</th><th>Severity</th><th>File</th><th>Detail</th></tr></thead>
        <tbody>
          ${a.architecturalRisks
            .map((r) => `<tr><td><code>${esc(r.id)}</code></td><td>${badge(r.severity)}</td><td><code>${esc(r.file)}</code></td><td>${esc(r.detail)}</td></tr>`)
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderFeatures(d) {
  const list = d.features.filter((f) => state.featureFilter === 'ALL' || f.completionStatus === state.featureFilter);
  const statuses = ['ALL', ...new Set(d.features.map((f) => f.completionStatus))];
  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 style="margin:0;">Feature Registry (${list.length} / ${d.features.length})</h3>
        <select id="feature-filter">
          ${statuses.map((st) => `<option value="${esc(st)}" ${state.featureFilter === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
        </select>
      </div>
      <table>
        <thead><tr><th>ID</th><th>Feature</th><th>Status</th><th>Tests</th><th>Changed</th><th>Paths & Issues</th></tr></thead>
        <tbody>
          ${list
            .map(
              (f) => `<tr>
                <td><code>${esc(f.id)}</code></td>
                <td><strong>${esc(f.name)}</strong><div class="kpi-sub">${esc(f.description)}</div></td>
                <td>${badge(f.completionStatus)}</td>
                <td>${badge(f.testCoverage)}</td>
                <td>${f.changedSincePrevious ? badge('MODIFIED') : '—'}</td>
                <td>
                  <div class="pill-row">${[...f.frontendPaths, ...f.backendPaths].slice(0, 3).map((p) => `<code>${esc(p)}</code>`).join('')}</div>
                  ${f.knownIssues?.length ? `<div class="kpi-sub" style="color:#fbbf24;">${esc(f.knownIssues.join(' · '))}</div>` : ''}
                </td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderSecurity(d) {
  const s = d.security;
  return `
    <div class="card">
      <h3>Security Finding Registry (${s.findings.length})</h3>
      <div class="kpi-sub" style="margin-bottom:12px;">
        npm audit (${esc(s.npmAudit.status)}): Critical ${s.npmAudit.vulnerabilities.critical} · High ${s.npmAudit.vulnerabilities.high} · Moderate ${s.npmAudit.vulnerabilities.moderate}
      </div>
      <table>
        <thead><tr><th>ID</th><th>Severity</th><th>Status</th><th>Description & Evidence</th><th>Remediation</th></tr></thead>
        <tbody>
          ${s.findings
            .map(
              (f) => `<tr>
                <td><code>${esc(f.id)}</code></td>
                <td>${badge(f.severity)}</td>
                <td>${badge(f.status)}</td>
                <td>
                  <strong>${esc(f.description)}</strong>
                  <div class="kpi-sub"><code>${esc(f.evidence)}</code></div>
                  <div class="kpi-sub">Files: ${f.affectedFiles.map((x) => `<code>${esc(x)}</code>`).join(' ')}</div>
                </td>
                <td>${esc(f.recommendedRemediation)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderTesting(d) {
  const t = d.testing;
  return `
    <div class="card">
      <h3>Test & Quality Execution Report</h3>
      <p class="kpi-sub">${esc(t.assessment)}</p>
      <table>
        <thead><tr><th>Suite</th><th>Result</th><th>Duration</th><th>Details</th></tr></thead>
        <tbody>
          <tr>
            <td>Intelligence Self-Tests (<code>node --test</code>)</td>
            <td>${t.intelligenceSuite.executed ? badge(t.intelligenceSuite.failed === 0 ? 'PASS' : 'FAIL') : badge('SKIPPED')}</td>
            <td>${t.intelligenceSuite.durationMs}ms</td>
            <td>${t.intelligenceSuite.passed}/${t.intelligenceSuite.total} passed</td>
          </tr>
          <tr>
            <td>Android <code>testDebugUnitTest</code></td>
            <td>${badge(t.androidUnitTest.status)}</td>
            <td>${t.androidUnitTest.durationMs}ms</td>
            <td>${esc(t.androidUnitTest.note)}</td>
          </tr>
          <tr>
            <td>Android Instrumented Test Check</td>
            <td>${t.androidInstrumentedTest.packageMismatch ? badge('BROKEN') : badge('PASS')}</td>
            <td>—</td>
            <td>Expected <code>${esc(t.androidInstrumentedTest.expectedPackage)}</code> vs <code>${esc(t.androidInstrumentedTest.actualApplicationId)}</code></td>
          </tr>
          <tr>
            <td>Vite Production Build</td>
            <td>${badge(d.build.status)}</td>
            <td>${d.build.durationMs}ms</td>
            <td>${d.build.assetCount} assets · Warnings: ${esc(d.build.warnings.join('; ') || 'none')}</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function renderDependencies(d) {
  const deps = d.dependencies;
  return `
    <div class="card">
      <h3>Dependencies (${deps.totalDeclared} declared · Unused runtime: ${esc(deps.unusedRuntimeDependencies.join(', ') || 'None')})</h3>
      <table>
        <thead><tr><th>Package</th><th>Version</th><th>Type</th><th>Used</th><th>Vulnerability</th><th>Available Update</th></tr></thead>
        <tbody>
          ${deps.inventory
            .map(
              (p) => `<tr>
                <td><code>${esc(p.name)}</code></td>
                <td><code>${esc(p.version)}</code></td>
                <td>${esc(p.kind)}</td>
                <td>${p.usedInSource ? badge('PASS') : badge('WARN')}</td>
                <td>${p.vulnerability ? badge(p.vulnerability) : '—'}</td>
                <td>${p.outdated?.latest ? `<code>${esc(p.outdated.latest)}</code>` : '—'}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderRoadmap(d) {
  return `
    <div class="card">
      <h3>Engineering Development Roadmap</h3>
      <table>
        <thead><tr><th>ID</th><th>Phase</th><th>Task</th><th>Priority</th><th>Complexity</th><th>Status</th><th>Acceptance Criteria</th></tr></thead>
        <tbody>
          ${d.roadmap
            .map(
              (r) => `<tr>
                <td><code>${esc(r.id)}</code></td>
                <td>${esc(r.phase)}</td>
                <td><strong>${esc(r.title)}</strong></td>
                <td>${esc(r.priority)}</td>
                <td>${esc(r.complexity)}</td>
                <td>${badge(r.status)}</td>
                <td>${esc(r.acceptanceCriteria)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderHistory(d) {
  const c = d.comparison;
  const snaps = (state.historyIndex?.snapshots || []).slice().reverse();
  return `
    <div class="card" style="margin-bottom:16px;">
      <h3>Latest Delta Comparison (${c.hasPrevious ? `vs ${esc(c.previousSnapshotId)}` : 'Baseline Snapshot'})</h3>
      <div class="pill-row">
        <span>Code Δ: <strong>${c.codeDeltaLines >= 0 ? '+' : ''}${c.codeDeltaLines} LOC</strong> (${c.codeDeltaFiles >= 0 ? '+' : ''}${c.codeDeltaFiles} files)</span>
        <span>· Readiness Δ: <strong>${c.readinessScoreDelta >= 0 ? '+' : ''}${c.readinessScoreDelta}%</strong></span>
        <span>· Bundle Δ: <strong>${c.bundleSizeDeltaKb >= 0 ? '+' : ''}${c.bundleSizeDeltaKb} kB</strong></span>
        <span>· Issues: New ${c.newIssues.length}, Resolved ${c.resolvedIssues.length}, Reopened ${c.reopenedIssues.length}</span>
      </div>
    </div>
    <div class="card">
      <h3>Immutable Snapshot Archive (${snaps.length})</h3>
      <table>
        <thead><tr><th>Snapshot ID</th><th>Timestamp</th><th>Commit</th><th>Readiness</th><th>LOC</th><th>Open Issues</th><th>Build</th></tr></thead>
        <tbody>
          ${snaps
            .map(
              (s) => `<tr>
                <td><code>${esc(s.snapshotId)}</code></td>
                <td>${esc(s.generatedAt)}</td>
                <td><code>${esc(s.shortCommit)}</code></td>
                <td>${s.verifiedScorePct}% (${s.checksVerifiedPct}% verified)</td>
                <td>${s.totalLinesOfCode.toLocaleString()}</td>
                <td>${s.openFindings}</td>
                <td>${badge(s.buildStatus)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderActivity(d) {
  return `
    <div class="card">
      <h3>Audit Execution Timeline</h3>
      <table>
        <thead><tr><th>Timestamp</th><th>Stage</th><th>Status</th><th>Detail</th></tr></thead>
        <tbody>
          ${(d.activity || [])
            .map(
              (ev) => `<tr>
                <td><code>${esc(ev.timestamp)}</code></td>
                <td><strong>${esc(ev.stage)}</strong></td>
                <td>${badge(ev.status)}</td>
                <td>${esc(ev.detail)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function render() {
  const banner = document.getElementById('status-banner');
  banner.style.display = state.error ? 'block' : 'none';
  banner.textContent = state.error;

  const btnScan = document.getElementById('btn-scan');
  const btnAudit = document.getElementById('btn-audit');
  btnScan.disabled = state.busy;
  btnAudit.disabled = state.busy;
  btnAudit.textContent = state.busy ? 'Running audit…' : 'Run Live Audit';

  const tabsEl = document.getElementById('tabs');
  tabsEl.innerHTML = SECTIONS.map(
    (s) => `<button class="tab ${state.tab === s.id ? 'active' : ''}" data-tab="${s.id}">${s.label}</button>`
  ).join('');
  tabsEl.querySelectorAll('button[data-tab]').forEach((el) => {
    el.onclick = () => {
      state.tab = el.dataset.tab;
      render();
    };
  });

  const d = state.latest;
  const metaEl = document.getElementById('hdr-meta');
  if (!d) {
    metaEl.textContent = 'No snapshot loaded';
    document.getElementById('view').innerHTML = '';
    return;
  }

  metaEl.textContent = `Snapshot ${d.snapshotId} · ${d.git.branch}@${d.git.shortCommit} · Updated ${new Date(d.generatedAt).toLocaleString()}`;

  const view = document.getElementById('view');
  const map = {
    overview: renderOverview,
    architecture: renderArchitecture,
    features: renderFeatures,
    security: renderSecurity,
    testing: renderTesting,
    dependencies: renderDependencies,
    roadmap: renderRoadmap,
    history: renderHistory,
    activity: renderActivity
  };
  view.innerHTML = (map[state.tab] || renderOverview)(d);

  const filterEl = document.getElementById('feature-filter');
  if (filterEl) {
    filterEl.onchange = (e) => {
      state.featureFilter = e.target.value;
      render();
    };
  }
}

document.getElementById('btn-scan').onclick = () => triggerRefresh('scan');
document.getElementById('btn-audit').onclick = () => triggerRefresh('audit');

let timer = setInterval(() => {
  if (document.getElementById('auto-refresh').checked && !state.busy) {
    loadData();
  }
}, 15000);

window.addEventListener('beforeunload', () => clearInterval(timer));
loadData();
