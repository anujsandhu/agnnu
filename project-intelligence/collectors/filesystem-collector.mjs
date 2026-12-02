import { promises as fs } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { IGNORE_DIRS, PATHS, redactText } from '../config/audit.config.mjs';

const CODE_EXTS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.css', '.java', '.xml', '.html']);

function isSensitiveFile(relPath) {
  const lower = relPath.toLowerCase();
  return (
    lower === '.env' ||
    lower.startsWith('.env.') && lower !== '.env.example' ||
    lower.endsWith('.jks') ||
    lower.endsWith('.keystore') ||
    lower.endsWith('keystore.properties') ||
    lower.endsWith('local.properties')
  );
}

async function walkDir(dir, out = []) {
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    const full = join(dir, ent.name);
    const rel = relative(PATHS.repoRoot, full).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      if (IGNORE_DIRS.has(ent.name)) continue;
      if (rel === 'project-intelligence/history' || rel === 'project-intelligence/reports') continue;
      if (rel === 'android/app/src/main/assets/public') continue;
      if (rel === 'android/build' || rel === 'android/capacitor-cordova-android-plugins/build') continue;
      await walkDir(full, out);
    } else if (ent.isFile()) {
      out.push({ full, rel });
    }
  }
  return out;
}

export async function collectFilesystemInfo() {
  const files = await walkDir(PATHS.repoRoot);
  const byExt = {};
  const modules = [];
  const todoItems = [];
  const envVarNames = new Set();
  const publicAssets = [];
  const personalPublicMedia = [];

  for (const { full, rel } of files) {
    const ext = extname(rel).toLowerCase() || '(no-ext)';
    byExt[ext] = (byExt[ext] || 0) + 1;

    if (rel.startsWith('public/')) {
      const stat = await fs.stat(full).catch(() => null);
      const isPersonalPhoto = /^public\/[^/]+\.(jpe?g|png)$/i.test(rel) && !/^public\/(icon-|apple-touch-icon)/.test(rel);
      if (isPersonalPhoto) {
        personalPublicMedia.push({ path: rel, bytes: stat?.size || 0 });
      } else {
        publicAssets.push({ path: rel, bytes: stat?.size || 0 });
      }
    }

    if (isSensitiveFile(rel)) continue;

    if (rel === '.env.example') {
      const raw = await fs.readFile(full, 'utf8').catch(() => '');
      for (const line of raw.split('\n')) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=/);
        if (m) envVarNames.add(m[1]);
      }
    }

    if (!CODE_EXTS.has(ext) && rel !== 'package.json') continue;
    if (rel.startsWith('docs/project-audit/')) continue;

    const stat = await fs.stat(full).catch(() => null);
    const content = await fs.readFile(full, 'utf8').catch(() => '');
    const lines = content ? content.split('\n').length : 0;

    if (rel.startsWith('src/') || rel.startsWith('scripts/') || rel === 'public/sw.js' || rel.startsWith('android/app/src/main/java/')) {
      modules.push({
        path: rel,
        ext,
        lines,
        bytes: stat?.size || 0,
        mtimeMs: Math.round(stat?.mtimeMs || 0),
        mtimeIso: stat ? new Date(stat.mtimeMs).toISOString() : null
      });

      const lineList = content.split('\n');
      lineList.forEach((txt, idx) => {
        if (/\b(TODO|FIXME|HACK|XXX)\b/.test(txt)) {
          todoItems.push({ file: rel, line: idx + 1, text: redactText(txt.trim()).slice(0, 140) });
        }
        const envMatches = txt.matchAll(/import\.meta\.env\.?(VITE_[A-Z0-9_]+)/g);
        for (const match of envMatches) envVarNames.add(match[1]);
      });
    }
  }

  modules.sort((a, b) => b.lines - a.lines);

  const srcJsModules = modules.filter((m) => m.path.startsWith('src/') && ['.js', '.jsx'].includes(m.ext));
  const javaModules = modules.filter((m) => m.ext === '.java');

  return {
    totalScannedFiles: files.length,
    extensions: byExt,
    modules,
    counts: {
      totalSourceModules: modules.length,
      totalLinesOfCode: modules.reduce((acc, m) => acc + m.lines, 0),
      jsModules: srcJsModules.length,
      javaModules: javaModules.length,
      buildScripts: modules.filter((m) => m.path.startsWith('scripts/')).length
    },
    largestFiles: modules.slice(0, 10),
    todos: todoItems,
    envVarNames: Array.from(envVarNames).sort(),
    publicAssets,
    personalPublicMedia,
    hasEnvFile: await fs.access(resolve(PATHS.repoRoot, '.env')).then(() => true).catch(() => false),
    hasKeystoreProps: await fs.access(resolve(PATHS.repoRoot, 'android/keystore.properties')).then(() => true).catch(() => false)
  };
}
