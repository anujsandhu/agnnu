import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const versionFile = resolve(rootDir, 'public/version.json');
const envPath = resolve(rootDir, '.env');

function loadDotEnv() {
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) continue;
    const eq = clean.indexOf('=');
    if (eq <= 0) continue;
    const key = clean.slice(0, eq).trim();
    let val = clean.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadDotEnv();

const manifest = JSON.parse(readFileSync(versionFile, 'utf8'));
const projectId = (process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
const apiKey = (process.env.VITE_FIREBASE_API_KEY || '').trim();
const fcmServerKey = (process.env.FCM_SERVER_KEY || '').trim();

const payload = {
  version: manifest.version,
  build: Number(manifest.build) || 1,
  notes: manifest.notes || 'Performance & sync improvements.',
  playUrl: 'https://play.google.com/store/apps/details?id=agunnu.vercel.app',
  publishedAt: Date.now()
};

async function run() {
  if (!projectId || !apiKey) {
    console.log('Missing VITE_FIREBASE_PROJECT_ID / VITE_FIREBASE_API_KEY in .env; skipping remote publish.');
    return;
  }

  // Try anonymous sign-in + write appSettings/appRelease (requires Firestore coupleMembers or admin token)
  const authRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true })
    }
  );
  const authJson = await authRes.json().catch(() => ({}));
  const idToken = authJson.idToken || '';

  const headers = { 'Content-Type': 'application/json' };
  if (idToken) headers.Authorization = `Bearer ${idToken}`;

  const docBody = {
    fields: {
      version: { stringValue: payload.version },
      build: { integerValue: String(payload.build) },
      notes: { stringValue: payload.notes },
      playUrl: { stringValue: payload.playUrl },
      publishedAt: { integerValue: String(payload.publishedAt) }
    }
  };

  const fsRes = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/appSettings/appRelease?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify(docBody)
    }
  );

  if (fsRes.ok) {
    console.log(`Published appSettings/appRelease -> v${payload.version} (#${payload.build})`);
  } else {
    const errText = await fsRes.text().catch(() => '');
    console.log(`Could not write appSettings/appRelease (${fsRes.status}): ${errText.slice(0, 180)}`);
  }

  if (fcmServerKey) {
    const fcmRes = await fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `key=${fcmServerKey}`
      },
      body: JSON.stringify({
        to: '/topics/agnnu_updates',
        notification: {
          title: 'New Agnnu update available ✨',
          body: `v${payload.version} is now on Google Play — tap to update.`,
          click_action: 'OPEN_PLAY_STORE'
        },
        data: {
          type: 'app_update',
          version: payload.version,
          build: String(payload.build),
          playUrl: payload.playUrl
        }
      })
    });
    console.log(`FCM broadcast status: ${fcmRes.status}`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
