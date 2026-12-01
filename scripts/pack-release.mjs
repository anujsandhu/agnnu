import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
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

const copied = [];
for (const item of artifacts) {
  if (existsSync(item.src)) {
    copyFileSync(item.src, item.dest);
    copied.push(item.dest.replace(rootDir + '/', ''));
  } else if (item.required) {
    throw new Error(`Required release artifact missing: ${item.src}`);
  }
}

console.log('Packaged release files:\n - ' + copied.join('\n - '));
