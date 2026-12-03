import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
const gradlePath = resolve(rootDir, 'android/app/build.gradle');
const outPath = resolve(rootDir, 'public/version.json');

let versionCode = 2;
if (existsSync(gradlePath)) {
  const gradleText = readFileSync(gradlePath, 'utf8');
  const match = gradleText.match(/versionCode\s+(\d+)/);
  if (match) {
    versionCode = Number(match[1]) || versionCode;
  }
}

const repo = (process.env.VITE_GITHUB_REPO || 'anujsandhu/anvesha').trim();
const version = pkg.version || '2.1.0';
const notes =
  'Faster real-time sync, upgraded Whisper chat with custom chat storage days, reactions & replies, Play Store in-app updates, and update notifications.';
const apkUrl =
  (process.env.VITE_ANDROID_APK_URL || '').trim() ||
  `https://github.com/${repo}/releases/latest`;

let existing = null;
if (existsSync(outPath)) {
  try {
    existing = JSON.parse(readFileSync(outPath, 'utf8'));
  } catch {
    existing = null;
  }
}

const sameContent =
  existing &&
  existing.version === version &&
  Number(existing.build) === versionCode &&
  existing.notes === notes &&
  existing.apkUrl === apkUrl;

const payload = {
  version,
  build: versionCode,
  minCompatibleVersion: '1.0.0',
  releasedAt: sameContent && existing.releasedAt ? existing.releasedAt : new Date().toISOString(),
  notes,
  apkUrl,
  githubRepo: repo
};

const serialized = JSON.stringify(payload, null, 2) + '\n';
if (!sameContent || !existsSync(outPath)) {
  writeFileSync(outPath, serialized, 'utf8');
  console.log(`Generated public/version.json -> v${payload.version} (build ${payload.build})`);
} else {
  console.log(`public/version.json up to date -> v${payload.version} (build ${payload.build})`);
}
