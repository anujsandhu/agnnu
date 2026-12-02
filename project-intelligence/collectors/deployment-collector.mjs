import { promises as fs } from 'node:fs';
import { resolve } from 'node:path';
import { PATHS } from '../config/audit.config.mjs';

export async function collectDeploymentInfo() {
  const vercelRaw = await fs.readFile(resolve(PATHS.repoRoot, 'vercel.json'), 'utf8').catch(() => '');
  const manifestRaw = await fs.readFile(resolve(PATHS.repoRoot, 'public/manifest.webmanifest'), 'utf8').catch(() => '');
  const swRaw = await fs.readFile(resolve(PATHS.repoRoot, 'public/sw.js'), 'utf8').catch(() => '');

  let hasCiWorkflows = false;
  const workflows = [];
  try {
    const entries = await fs.readdir(resolve(PATHS.repoRoot, '.github/workflows'), { withFileTypes: true });
    for (const ent of entries) {
      if (ent.isFile() && /\.(ya?ml)$/i.test(ent.name)) {
        workflows.push(ent.name);
        hasCiWorkflows = true;
      }
    }
  } catch {
    // No .github/workflows yet
  }

  let vercelParsed = {};
  try { vercelParsed = JSON.parse(vercelRaw || '{}'); } catch { /* Ignore */ }
  let webManifest = {};
  try { webManifest = JSON.parse(manifestRaw || '{}'); } catch { /* Ignore */ }

  const headerKeys = [];
  for (const rule of vercelParsed.headers || []) {
    for (const h of rule.headers || []) {
      if (!headerKeys.includes(h.key)) headerKeys.push(h.key);
    }
  }

  return {
    vercel: {
      configured: Boolean(vercelRaw),
      framework: vercelParsed.framework || null,
      outputDirectory: vercelParsed.outputDirectory || null,
      configuredHeaders: headerKeys
    },
    pwa: {
      manifestPresent: Boolean(manifestRaw),
      name: webManifest.name || null,
      serviceWorkerCacheName: swRaw.match(/CACHE_NAME\s*=\s*'([^']+)'/)?.[1] || null
    },
    ciCd: {
      hasWorkflows: hasCiWorkflows,
      workflowFiles: workflows
    },
    externalDeploymentVerified: false,
    note: 'Live Vercel deployment logs and Google Play Console track statuses are external to the local workspace.'
  };
}
