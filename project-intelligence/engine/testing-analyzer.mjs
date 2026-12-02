export function analyzeTesting(testResults) {
  return {
    hasAppUnitTests: testResults.hasAppJsTests,
    hasLinting: testResults.hasLintScript,
    hasTypechecking: testResults.hasTypecheckScript,
    intelligenceSuite: testResults.intelligenceTests,
    androidUnitTest: testResults.android.unitTest,
    androidInstrumentedTest: testResults.android.instrumentedTest,
    totalTests: testResults.totalTests,
    passedTests: testResults.passedTests,
    failedTests: testResults.failedTests,
    skippedTests: testResults.skippedTests,
    functionalAppCoveragePct: 0,
    assessment: !testResults.hasAppJsTests
      ? 'Critical coverage gap: zero JS/React unit or E2E tests and broken Android instrumented test package assertion.'
      : 'Test suites active.'
  };
}
