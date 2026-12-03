# System & Technical Architecture

> **Snapshot:** `2026-12-03T130513Z` · **Revision:** `main@0c0d227` (`v2.6.4`, build `38`)

---

## 1. Architectural Overview

Agnnu operates as a **Local-First Client-Hybrid Serverless Application**:
- **Frontend SPA / PWA:** React `19.3.1` + Vite `8.0.3` + Tailwind CSS `4.2.2`, Framer Motion `12.38.0`, Zustand `5.1.0` (transient telemetry/UI prefs), TanStack Query `5.108.4` (single release query), and Service Worker `public/sw.js` (`iloveyou-app-v6`).
- **Offline Persistence & Sync Engine (V5):** Unified `LocalDatabase` facade over custom Android `AgnnuSqlitePlugin` (`SQLiteOpenHelper`, `agnnu_offline_v5.db`) or Web `DexieAdapter` (IndexedDB `agnnu_offline_v5_db`), backed by `SyncQueue`, `RetryManager`, `ConflictResolver`, `AttachmentQueue`, and `MessagingEngine`.
- **Cloud BaaS:** Firebase Anonymous Auth (`src/services/auth.js`) + Cloud Firestore (`10` collections/groups via persistent local multi-tab cache + live `onSnapshot` streams) + Cloudinary image CDN.
- **Serverless Edge API (`api/`):** `3` Vercel serverless Node functions (`api/groq.js`, `api/media/sign.js`, `api/media/destroy.js`). *(Optional for web; Android native falls back when no remote `VITE_MEDIA_SIGN_URL` / `VITE_GROQ_PROXY_URL` is configured).*
- **Android Native Shell (`android/`):** Capacitor `9.0.0` (`compileSdk 37`, `targetSdk 36`, `minSdk 26`) with `8` Java classes (`3,382` LOC) providing `BiometricPrompt`, `LocationManager`, `AppWidgetProvider`, `WorkManager`, `EncryptedSharedPreferences`, `Play AppUpdateManager`, and a foreground polling service.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["React 19 UI + WebView / Browser"]
        App["App.jsx (3102 LOC)\nAuth, Lock, Routing, GPS, Updates"]
        Tabs["CoupleSpaceView (3171 LOC) | DailyCheckin | StudyTabView (1585 LOC) | AlbumView | PortraitCanvas (Worker)"]
        Zustand["useAppStore (Zustand)\nSync telemetry & Haptics"]
        App --> Tabs
        App --> Zustand
    end

    subgraph Offline["V5 Offline-First Data Layer"]
        Repo["MessagingEngine & OfflineRepositories"]
        Sync["SyncEngine + SyncQueue + RetryManager + ConflictResolver"]
        Attach["AttachmentQueue (SHA-256 Dedupe)"]
        LDB["LocalDatabase Facade"]
        Dexie["DexieAdapter (IndexedDB)"]
        SQLite["SQLiteAdapter -> AgnnuSqlitePlugin (Java)"]
        Repo --> Sync
        Repo --> LDB
        Attach --> LDB
        Sync --> Repo
        LDB --> Dexie
        LDB --> SQLite
    end

    subgraph Native["Android Capacitor 9 Native Layer (Java)"]
        Main["MainActivity\nEdge-to-Edge, Back Bridge, Play Updates"]
        Perms["AppPermissionsPlugin\nBiometric, GPS, Device Status"]
        FGS["PartnerSyncService\n4s/12s Foreground Polling Loop"]
        WM["AgnnuSyncWorker\n15m Periodic WorkManager"]
        Widget["AgnnuCoupleWidgetProvider + AgnnuWidgetStore"]
        Prefs["AgnnuSecurePrefs (EncryptedSharedPreferences)"]
        FGS --> Prefs
        FGS --> Widget
        WM --> Prefs
    end

    subgraph Cloud["External Cloud & Serverless"]
        FBAuth["Firebase Anonymous Auth"]
        FS[("Cloud Firestore\ncoupleMembers, conversations,\nportraits, dailyCheckins, etc.")]
        Cld["Cloudinary Image CDN"]
        Groq["Groq AI API"]
        Vercel["Vercel /api/*\ngroq, media/sign, media/destroy"]
    end

    Tabs --> Repo
    Sync -->|Web SDK onSnapshot/Writes| FS
    Attach --> Vercel
    Attach --> Cld
    FGS -->|REST GET/PATCH (No Bearer Token!)| FS
    Tabs -->|Direct Key or /api/groq| Groq
    App --> FBAuth
    App --> Perms
```

---

## 3. Synchronization & Message Delivery Dataflow

```mermaid
sequenceDiagram
    participant UI as CoupleSpaceView / WhisperChat
    participant ME as MessagingEngine
    participant LDB as LocalDatabase (SQLite / Dexie)
    participant SQ as SyncQueue
    participant SE as SyncEngine
    participant FS as Cloud Firestore

    UI->>ME: sendMessage(text, attachmentOpId)
    ME->>LDB: put('messages', LOCAL_PENDING)
    ME->>SQ: enqueue(MESSAGE_SEND, dependsOn)
    LDB-->>UI: Immediate optimistic UI update
    SE->>SE: Check NetworkMonitor & dependency state
    SE->>FS: Write /conversations/{id}/messages/{messageId}
    FS-->>SE: Server ACK
    SE->>LDB: Update status = SERVER_ACCEPTED
    FS-->>ME: Partner onSnapshot -> DELIVERED / READ receipt
```

---

## 4. Verified Architectural Weaknesses & Duplication

1. **Monolithic UI Root & Feature Components (`ARCH-MONO-UI`):**
   - `src/App.jsx` (`3,102` LOC), `src/components/CoupleSpaceView.jsx` (`3,171` LOC), and `src/components/StudyTabView.jsx` (`1,585` LOC) mix networking, timers, animation state, and heavy JSX inside single components.
   - *Consequence:* High JS parse overhead and wide state invalidation scopes across tabs.
2. **Dual Legacy + V5 Write Paths (`ARCH-DUAL-PATH`):**
   - `src/services/firestore.js` (`1,813` LOC) maintains both modern V5 subcollections (`conversations/main/messages`) AND legacy singleton mirrors (`mirrorSignalToLegacy` writing `appSettings/coupleSignals` + `appSettings/coupleLive` simultaneously).
   - Meanwhile, new `StudyTabView` data (`agnnu_study_data_v1_*` tasks, reminders, logs) uses raw `localStorage` instead of `LocalDatabase` + `SyncEngine`, creating 3 distinct storage patterns (`LocalDatabase`, `localStorage`, and direct `firestore.js` helpers).
3. **Authentication Split-Brain Between JS & Native Java (`ARCH-AUTH-SPLIT`):**
   - JS authenticates via Firebase Anonymous Auth (`signInAnonymously`), whereas Android native `PartnerSyncService.java` and `AgnnuSyncWorker.java` communicate with Firestore REST using only `X-Goog-Api-Key` without persisting or refreshing the Firebase ID Token.
4. **Singleton Monolithic Documents (`ARCH-SINGLETON-DOCS`):**
   - `appSettings/coupleSignals` and `appSettings/coupleLive` multiplex pings, location, typing, alarms, study summaries, daily question answers, and 24h whisper arrays inside single 1 MiB documents without per-couple `/couples/{coupleId}` tenant isolation.
5. **Continuous Native Polling vs Event-Driven Push (`ARCH-POLLING-OVERHEAD`):**
   - `PartnerSyncService` runs a continuous `ScheduledExecutorService` every **4 seconds (interactive)** or **12 seconds (screen off)** rather than Firebase Cloud Messaging (FCM).
6. **Redundant Dependencies (`ARCH-DEP-OVERLAP`):**
   - `lucide-react` (`1.12.0`) is imported once (`Dialog.jsx`) alongside `@phosphor-icons/react` (`2.1.10`).
   - `@tanstack/react-query` (`5.108.4`) wraps the whole app (`QueryClientProvider` in `main.jsx`) solely for a single update-check `useQuery` in `App.jsx:1324`.
