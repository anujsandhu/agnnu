import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
const version = pkg.version || '2.1.0';
const releaseDir = resolve(rootDir, 'release');
mkdirSync(releaseDir, { recursive: true });

const artifacts = [
  {
    src: resolve(rootDir, 'android/app/build/outputs/apk/release/app-release.apk'),
    dest: resolve(releaseDir, `agnnu-v${version}-release.apk`),
    required: false
  },
  {
    src: resolve(rootDir, 'android/app/build/outputs/bundle/release/app-release.aab'),
    dest: resolve(releaseDir, `agnnu-v${version}-play.aab`),
    required: false
  },
  {
    src: resolve(rootDir, 'android/app/build/outputs/apk/debug/app-debug.apk'),
    dest: resolve(releaseDir, `agnnu-v${version}-debug.apk`),
    required: false
  },
  {
    src: resolve(rootDir, 'public/version.json'),
    dest: resolve(releaseDir, 'version.json'),
    required: true
  }
];

const MAX_KEPT_VERSIONS = 5;

function parseSemverParts(ver) {
  return ver.split('.').map((n) => Number.parseInt(n, 10) || 0);
}

function compareSemverDesc(a, b) {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pb[i] || 0) - (pa[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function pruneOldReleaseVersions(dir, keepCount = MAX_KEPT_VERSIONS) {
  const versionPattern = /^agnnu-v(\d+\.\d+\.\d+)-/;
  const entries = readdirSync(dir);
  const versions = new Set();
  for (const name of entries) {
    const m = name.match(versionPattern);
    if (m) versions.add(m[1]);
  }
  const keepSet = new Set(Array.from(versions).sort(compareSemverDesc).slice(0, keepCount));
  const removed = [];
  for (const name of entries) {
    const m = name.match(versionPattern);
    if (m && !keepSet.has(m[1])) {
      unlinkSync(resolve(dir, name));
      removed.push(name);
    }
  }
  return removed;
}

const copied = [];
for (const item of artifacts) {
  if (existsSync(item.src)) {
    copyFileSync(item.src, item.dest);
    copied.push(item.dest.replace(rootDir + '/', ''));
  } else if (item.required) {
    throw new Error(`Required release artifact missing: ${item.src}`);
  }
}

const pruned = pruneOldReleaseVersions(releaseDir, MAX_KEPT_VERSIONS);
console.log('Packaged release files:\n - ' + copied.join('\n - '));
if (pruned.length > 0) {
  console.log(`Pruned ${pruned.length} older release files (keeping last ${MAX_KEPT_VERSIONS} versions).`);
}
