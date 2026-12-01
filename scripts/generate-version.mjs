import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
const gradlePath = resolve(rootDir, 'android/app/build.gradle');

let versionCode = 20100;
if (existsSync(gradlePath)) {
  const gradleText = readFileSync(gradlePath, 'utf8');
  const match = gradleText.match(/versionCode\s+(\d+)/);
  if (match) {
    versionCode = Number(match[1]) || versionCode;
  }
}

const payload = {
  version: pkg.version || '2.1.0',
  build: versionCode,
  minCompatibleVersion: '1.0.0',
  releasedAt: new Date().toISOString(),
  notes: 'Faster loading, offline alert popup, auto-updates, and full backward compatibility.',
  apkUrl: process.env.VITE_ANDROID_APK_URL || ''
};

writeFileSync(resolve(rootDir, 'public/version.json'), JSON.stringify(payload, null, 2) + '\n', 'utf8');
console.log(`Generated public/version.json -> v${payload.version} (build ${payload.build})`);
