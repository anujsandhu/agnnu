# Agnnu V4 Regression Testing

## Automated Unit & Integration Suite
Command executed:
`node --test project-intelligence/scripts/project-intelligence.test.mjs scripts/agnnu-v4.test.mjs`

Verified passing assertions (12/12 passing):
1. `redactText strips API keys and GitHub tokens cleanly`
2. `analyzeSecurity transitions findings from OPEN -> FIXED -> REOPENED`
3. `evaluateReadiness never counts UNKNOWN checks as PASS`
4. `compareSnapshots calculates code, readiness, and finding deltas accurately`
5. `validateLatestSnapshot validates minimal compliant shape`
6. `design tokens define coherent themes, springs, and gesture thresholds`
7. `mergeCoupleState merges old coupleLive and new coupleSignals cleanly`
8. `identityPersistence survives wiped localStorage via cookie recovery & device binding`
9. `tileOrder normalizes dashboard layouts and persists custom bucket list order`
10. `Zustand store tracks syncStatus and telemetry cleanly`
11. `deleteBucketItem removes seed items permanently without resurrecting defaults`
12. `mergeCoupleState merges songOfTheDay and includes song tile in defaults`

## Live Groq API & Native Android Compilation
- **Groq API Live Verification (`qwen/qwen3.8-27b`, HTTP `200 OK`)**: Verified fresh distinct outputs across romantic Hero greeting line, Daily Reflection question, and two sequential distinct "Good evening" quick messages.
- **Android Java Verification**: `cd android && JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home ./gradlew compileDebugJavaWithJavac` -> `BUILD SUCCESSFUL in 9s` (Android `.aab` release bundling intentionally deferred per explicit user instruction).
