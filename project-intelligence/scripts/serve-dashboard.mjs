import http from 'node:http';
import { promises as fs } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PATHS } from '../config/audit.config.mjs';
import { runIntelligence } from '../engine/orchestrator.mjs';

let activeRefresh = null;

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

export async function handleDashboardRequest(req, res) {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = url.pathname;

  if (!pathname.startsWith('/project-intelligence')) {
    return false;
  }

  if (pathname === '/project-intelligence' || pathname === '/project-intelligence/') {
    const html = await fs.readFile(resolve(PATHS.dashboard, 'index.html'), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return true;
  }

  if (pathname === '/project-intelligence/app.js') {
    const js = await fs.readFile(resolve(PATHS.dashboard, 'app.js'), 'utf8');
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(js);
    return true;
  }

  if (pathname === '/project-intelligence/api/latest') {
    const raw = await fs.readFile(resolve(PATHS.reports, 'latest.json'), 'utf8').catch(() => null);
    if (!raw) {
      sendJson(res, 404, { error: 'No audit report generated yet' });
      return true;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(raw);
    return true;
  }

  if (pathname === '/project-intelligence/api/history') {
    const raw = await fs.readFile(resolve(PATHS.reports, 'history-index.json'), 'utf8').catch(() => null);
    sendJson(res, 200, raw ? JSON.parse(raw) : { count: 0, snapshots: [] });
    return true;
  }

  if (pathname === '/project-intelligence/api/refresh' && req.method === 'POST') {
    const mode = ['scan', 'audit', 'security', 'test', 'build', 'all'].includes(url.searchParams.get('mode'))
      ? url.searchParams.get('mode')
      : 'audit';
    try {
      if (!activeRefresh) {
        activeRefresh = runIntelligence({
          mode,
          saveHistory: mode !== 'scan',
          skipOutdated: mode === 'scan',
          runGradleTests: mode === 'all' || mode === 'test'
        }).finally(() => {
          activeRefresh = null;
        });
      }
      const result = await activeRefresh;
      sendJson(res, 200, {
        ok: true,
        snapshotId: result.snapshot.snapshotId,
        generatedAt: result.snapshot.generatedAt
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Audit execution error' });
    }
    return true;
  }

  sendJson(res, 404, { error: 'Not found' });
  return true;
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] || '').href;
if (isMain) {
  const port = Number(process.env.INTELLIGENCE_PORT || 4174);
  const server = http.createServer(async (req, res) => {
    if (req.url === '/' || req.url === '') {
      res.writeHead(302, { Location: '/project-intelligence/' });
      res.end();
      return;
    }
    const handled = await handleDashboardRequest(req, res).catch((err) => {
      sendJson(res, 500, { error: err?.message || 'Internal error' });
      return true;
    });
    if (!handled) sendJson(res, 404, { error: 'Not found' });
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`Agnnu Project Intelligence Dashboard running privately at http://127.0.0.1:${port}/project-intelligence/`);
  });
}
