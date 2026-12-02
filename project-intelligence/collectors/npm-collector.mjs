import { promises as fs } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { PATHS } from '../config/audit.config.mjs';

const execFileAsync = promisify(execFile);

export async function collectNpmInfo({ modules = [], skipOutdated = false } = {}) {
  const pkgPath = resolve(PATHS.repoRoot, 'package.json');
  const pkg = JSON.parse(await fs.readFile(pkgPath, 'utf8'));
  const deps = pkg.dependencies || {};
  const devDeps = pkg.devDependencies || {};
  const allPackages = new Set([...Object.keys(deps), ...Object.keys(devDeps)]);

  // Detect referenced package imports in src/ and scripts/
  const usedInSrc = new Set();
  for (const mod of modules) {
    if (!mod.path.startsWith('src/') && !mod.path.startsWith('scripts/')) continue;
    const raw = await fs.readFile(resolve(PATHS.repoRoot, mod.path), 'utf8').catch(() => '');
    const importMatches = raw.matchAll(/(?:import|from)\s+['"]([^'"./][^'"]*)['"]|import\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g);
    for (const m of importMatches) {
      const spec = m[1] || m[2] || '';
      if (!spec || spec.startsWith('node:')) continue;
      const pkgName = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      usedInSrc.add(pkgName);
    }
  }

  // Runtime/tooling implicit dependencies used by build configs, CLI, or Capacitor sync
  const implicitTooling = new Set([
    '@capacitor/android',
    '@capacitor/cli',
    '@tailwindcss/vite',
    '@vitejs/plugin-react',
    'tailwindcss',
    'vite'
  ]);

  const unusedDependencies = Object.keys(deps).filter((name) => !usedInSrc.has(name) && !implicitTooling.has(name));

  let outdated = {};
  let outdatedStatus = 'skipped';
  if (!skipOutdated) {
    try {
      const { stdout } = await execFileAsync('npm', ['outdated', '--json'], {
        cwd: PATHS.repoRoot,
        timeout: 12000
      });
      outdated = stdout ? JSON.parse(stdout) : {};
      outdatedStatus = 'checked';
    } catch (err) {
      // npm outdated exits 1 cleanly when outdated packages exist
      if (err?.stdout) {
        try {
          outdated = JSON.parse(err.stdout);
          outdatedStatus = 'checked';
        } catch {
          outdatedStatus = 'unavailable';
        }
      } else {
        outdatedStatus = 'unavailable';
      }
    }
  }

  return {
    packageName: pkg.name,
    version: pkg.version,
    dependencies: deps,
    devDependencies: devDeps,
    dependencyCount: Object.keys(deps).length,
    devDependencyCount: Object.keys(devDeps).length,
    totalDeclared: allPackages.size,
    usedInSource: Array.from(usedInSrc).sort(),
    unusedDependencies,
    scripts: Object.keys(pkg.scripts || {}),
    outdatedStatus,
    outdatedPackages: outdated
  };
}
