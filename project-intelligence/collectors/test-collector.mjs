import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { PATHS } from '../config/audit.config.mjs';

const execFileAsync = promisify(execFile);

export async function collectTestResults({ runTests = true, runGradleTests = true } = {}) {
  const pkg = JSON.parse(await fs.readFile(resolve(PATHS.repoRoot, 'package.json'), 'utf8'));
  const hasJsTestScript = Boolean(pkg.scripts?.test);
  const hasLintScript = Boolean(pkg.scripts?.lint);
  const hasTypecheckScript = Boolean(pkg.scripts?.typecheck);

  // Inspect Android tests
  const unitTestPath = resolve(PATHS.repoRoot, 'android/app/src/test/java/com/getcapacitor/myapp/ExampleUnitTest.java');
  const instrTestPath = resolve(PATHS.repoRoot, 'android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java');
  const buildGradleRaw = await fs.readFile(resolve(PATHS.repoRoot, 'android/app/build.gradle'), 'utf8').catch(() => '');
  const appId = buildGradleRaw.match(/applicationId\s+["']([^"']+)["']/)?.[1] || 'unknown';

  const unitTestRaw = await fs.readFile(unitTestPath, 'utf8').catch(() => '');
  const instrTestRaw = await fs.readFile(instrTestPath, 'utf8').catch(() => '');
  const instrExpectedPkg = instrTestRaw.match(/assertEquals\(\s*"([^"]+)"/)?.[1] || null;

  // Discover and execute app JS test suites (scripts/agnnu-*.test.mjs)
  const scriptsDir = resolve(PATHS.repoRoot, 'scripts');
  const scriptEntries = await fs.readdir(scriptsDir).catch(() => []);
  const appTestFiles = scriptEntries
    .filter((f) => f.endsWith('.test.mjs'))
    .sort()
    .map((f) => resolve(scriptsDir, f));

  let appJsSuite = { executed: false, passed: 0, failed: 0, skipped: 0, total: 0, durationMs: 0, output: '' };
  if (runTests && appTestFiles.length > 0) {
    const t0 = Date.now();
    try {
      const { stdout, stderr } = await execFileAsync('node', ['--test', ...appTestFiles], {
        cwd: PATHS.repoRoot,
        timeout: 60000
      });
      const text = `${stdout}\n${stderr}`;
      const passMatch = text.match(/(?:#|ℹ)\s*pass\s+(\d+)/i);
      const failMatch = text.match(/(?:#|ℹ)\s*fail\s+(\d+)/i);
      const skipMatch = text.match(/(?:#|ℹ)\s*skipped\s+(\d+)/i);
      const totalMatch = text.match(/(?:#|ℹ)\s*tests\s+(\d+)/i);
      appJsSuite = {
        executed: true,
        passed: Number(passMatch?.[1] || 0),
        failed: Number(failMatch?.[1] || 0),
        skipped: Number(skipMatch?.[1] || 0),
        total: Number(totalMatch?.[1] || 0),
        durationMs: Date.now() - t0,
        output: stdout.slice(-1500)
      };
    } catch (err) {
      appJsSuite = {
        executed: true,
        passed: 0,
        failed: 1,
        skipped: 0,
        total: 1,
        durationMs: Date.now() - t0,
        output: (err?.stdout || err?.stderr || err?.message || '').slice(-1500)
      };
    }
  }

  // Execute node:test suite for project-intelligence itself
  let intelSuite = { executed: false, passed: 0, failed: 0, skipped: 0, total: 0, durationMs: 0, output: '' };
  const testFile = resolve(PATHS.intelRoot, 'scripts/project-intelligence.test.mjs');
  const hasIntelTests = await fs.access(testFile).then(() => true).catch(() => false);
  if (runTests && hasIntelTests) {
    const t0 = Date.now();
    try {
      const { stdout, stderr } = await execFileAsync('node', ['--test', testFile], {
        cwd: PATHS.repoRoot,
        timeout: 30000
      });
      const text = `${stdout}\n${stderr}`;
      const passMatch = text.match(/(?:#|ℹ)\s*pass\s+(\d+)/i);
      const failMatch = text.match(/(?:#|ℹ)\s*fail\s+(\d+)/i);
      const skipMatch = text.match(/(?:#|ℹ)\s*skipped\s+(\d+)/i);
      const totalMatch = text.match(/(?:#|ℹ)\s*tests\s+(\d+)/i);
      intelSuite = {
        executed: true,
        passed: Number(passMatch?.[1] || 0),
        failed: Number(failMatch?.[1] || 0),
        skipped: Number(skipMatch?.[1] || 0),
        total: Number(totalMatch?.[1] || 0),
        durationMs: Date.now() - t0,
        output: stdout.slice(-1500)
      };
    } catch (err) {
      intelSuite = {
        executed: true,
        passed: 0,
        failed: 1,
        skipped: 0,
        total: 1,
        durationMs: Date.now() - t0,
        output: (err?.stdout || err?.stderr || err?.message || '').slice(-1500)
      };
    }
  }

  // Run Gradle unit test if requested
  let androidUnitTest = { executed: false, status: 'skipped', durationMs: 0, note: 'Template stub only (2+2=4)' };
  if (runTests && runGradleTests) {
    const t0 = Date.now();
    const macJava21 = '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home';
    const hasMacJava21 = await fs.access(macJava21).then(() => true).catch(() => false);
    const javaHome = hasMacJava21 ? macJava21 : (process.env.JAVA_HOME || macJava21);
    try {
      await execFileAsync('./gradlew', ['testDebugUnitTest', '--console=plain'], {
        cwd: resolve(PATHS.repoRoot, 'android'),
        env: { ...process.env, JAVA_HOME: javaHome },
        timeout: 90000
      });
      androidUnitTest = {
        executed: true,
        status: unitTestRaw.includes('2 + 2') ? 'passed_stub' : 'passed',
        durationMs: Date.now() - t0,
        note: unitTestRaw.includes('2 + 2') ? 'Template ExampleUnitTest passed (trivial 2+2 stub)' : 'Android JUnit tests passed'
      };
    } catch (err) {
      androidUnitTest = {
        executed: true,
        status: 'failed',
        durationMs: Date.now() - t0,
        note: (err?.stderr || err?.message || 'Gradle failed').slice(-500)
      };
    }
  }

  const androidPassCount = androidUnitTest.executed && androidUnitTest.status !== 'failed' ? 1 : 0;
  return {
    hasAppJsTests: appTestFiles.length > 0,
    hasJsTestScript,
    hasLintScript,
    hasTypecheckScript,
    appTestFilesCount: appTestFiles.length,
    appJsTests: appJsSuite,
    intelligenceTests: intelSuite,
    android: {
      unitTest: androidUnitTest,
      instrumentedTest: {
        present: Boolean(instrTestRaw),
        expectedPackage: instrExpectedPkg,
        actualApplicationId: appId,
        packageMismatch: Boolean(instrExpectedPkg && instrExpectedPkg !== appId)
      }
    },
    totalTests: intelSuite.total + appJsSuite.total + (androidUnitTest.executed ? 1 : 0),
    passedTests: intelSuite.passed + appJsSuite.passed + androidPassCount,
    failedTests:
      intelSuite.failed +
      appJsSuite.failed +
      (androidUnitTest.status === 'failed' ? 1 : 0) +
      (instrExpectedPkg && instrExpectedPkg !== appId ? 1 : 0),
    skippedTests: intelSuite.skipped + appJsSuite.skipped + (androidUnitTest.executed ? 0 : 1)
  };
}
