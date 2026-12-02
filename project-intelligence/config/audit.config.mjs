import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const INTEL_ROOT = resolve(__dirname, '..');
export const REPO_ROOT = resolve(INTEL_ROOT, '..');

export const PATHS = {
  repoRoot: REPO_ROOT,
  intelRoot: INTEL_ROOT,
  config: resolve(INTEL_ROOT, 'config'),
  schemas: resolve(INTEL_ROOT, 'schemas'),
  collectors: resolve(INTEL_ROOT, 'collectors'),
  engine: resolve(INTEL_ROOT, 'engine'),
  dashboard: resolve(INTEL_ROOT, 'dashboard'),
  reports: resolve(INTEL_ROOT, 'reports'),
  history: resolve(INTEL_ROOT, 'history'),
  docsAudit: resolve(REPO_ROOT, 'docs/project-audit'),
  srcDir: resolve(REPO_ROOT, 'src'),
  publicDir: resolve(REPO_ROOT, 'public'),
  scriptsDir: resolve(REPO_ROOT, 'scripts'),
  androidMainDir: resolve(REPO_ROOT, 'android/app/src/main')
};

export const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'release',
  '.gradle',
  'build',
  '.kotlin',
  '.vercel',
  '.cache'
]);

export const REDACT_ENV_PATTERNS = [
  /KEY/i,
  /SECRET/i,
  /TOKEN/i,
  /PASS/i,
  /PWD/i,
  /AUTH/i,
  /CERT/i,
  /CREDENTIAL/i
];

export const SECRET_VALUE_REGEXES = [
  /AIza[0-9A-Za-z\-_]{30,}/g,
  /-----BEGIN [A-Z ]+PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+PRIVATE KEY-----/g,
  /ghp_[A-Za-z0-9]{20,}/g,
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /xox[baprs]-[A-Za-z0-9-]+/g
];

export function redactText(input = '') {
  let out = String(input ?? '');
  for (const re of SECRET_VALUE_REGEXES) {
    out = out.replace(re, '[REDACTED]');
  }
  return out;
}

export const READINESS_WEIGHTS = {
  authentication: 12,
  authorization: 12,
  databaseSecurity: 12,
  apiSecurity: 8,
  mediaSecurity: 8,
  automatedTesting: 10,
  buildStability: 8,
  dependencyHealth: 6,
  androidReliability: 6,
  performance: 5,
  monitoring: 5,
  backupAndRecovery: 4,
  deploymentConfiguration: 4
};
