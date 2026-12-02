import { promises as fs } from 'node:fs';
import { resolve } from 'node:path';
import { PATHS } from '../config/audit.config.mjs';

export async function analyzeApis() {
  const pluginJava = await fs.readFile(resolve(PATHS.repoRoot, 'android/app/src/main/java/com/anvesha/iloveyou/AppPermissionsPlugin.java'), 'utf8').catch(() => '');
  const bridgeMethods = [];
  for (const m of pluginJava.matchAll(/@PluginMethod\s+public\s+void\s+([a-zA-Z0-9_]+)\s*\(/g)) {
    bridgeMethods.push(m[1]);
  }

  return {
    customServerApiEndpoints: 0,
    externalApis: [
      {
        name: 'Cloud Firestore REST v1 (Android Foreground Service)',
        method: 'GET / PATCH',
        endpoint: 'https://firestore.googleapis.com/v1/projects/{projectId}/databases/(default)/documents/appSettings/coupleSignals',
        auth: 'Firebase API key query param (no user bearer auth)',
        status: 'Implemented'
      },
      {
        name: 'Cloud Firestore Web SDK v13 Streams',
        method: 'WebChannel onSnapshot / setDoc / getDocs',
        endpoint: 'https://firestore.googleapis.com',
        auth: 'Open rules (allow read, write: if true)',
        status: 'Implemented'
      },
      {
        name: 'Cloudinary Unsigned Image Upload',
        method: 'POST multipart/form-data',
        endpoint: 'https://api.cloudinary.com/v1_1/{cloudName}/image/upload',
        auth: 'Unsigned preset (delete API unimplemented)',
        status: 'Partially implemented'
      },
      {
        name: 'Optional Native Version Manifest Check',
        method: 'GET',
        endpoint: '{VITE_VERSION_CHECK_URL} (optional)',
        auth: 'None',
        status: 'Implemented (native only)'
      }
    ],
    capacitorNativeBridgeMethods: bridgeMethods
  };
}
