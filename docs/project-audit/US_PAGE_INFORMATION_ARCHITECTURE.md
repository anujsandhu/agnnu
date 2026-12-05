# Us page information architecture

## Existing ownership and feature inventory

App.jsx owns identity, Firebase authentication, the shared couple document, native permission and location callbacks, connectivity, and the Us, Daily, Study and Album tabs. CoupleSpaceView owns the Us tile layout, optimistic state, feature editors and shared confirmation dialog. It receives the existing services through its imports and App callbacks. Zustand supplies the synchronization status. WhisperChatModal is lazy-loaded and owns the fullscreen thread, selection, attachment viewer and profile sheet.

| Current tile | Destination | State, persistence and dependencies |
| --- | --- | --- |
| Couple sanctuary | Dashboard and Connection | Profiles, relationship date, activity, location, battery, device and sharing state come from App and the shared couple document. Refresh uses App's existing permission and native location callbacks. Daily and Living shortcuts use the existing tab callbacks. |
| Mood and pings | Connection | Both moods and custom options live in the shared couple document. The mood picker supports presets, saving and selecting a custom mood, and management of saved choices. Selection uses the existing local-first repository. Saving a new custom choice uses the shared settings service and requires connectivity. The thread shows the last ping using the existing payload and sender. |
| Song of the day | Soundtrack | The shared song is read from the couple document. The editor calls the existing song service and has local title and URL drafts. The YouTube iframe is enabled by an explicit play action. |
| One-click alarm | Direct Signal | The mode persists locally. Message templates, custom and AI message actions use the existing send handler, which requires connectivity. Sound testing calls the existing native-aware audio utility. App owns receiving, notifications and native permissions. |
| Daily question | Daily Moments on Us | The question and both answers are keyed by the existing day prompt. The editor uses the existing one-answer guard and shared-state write. |
| Quick notes | Daily Moments on Us | Custom shortcuts are backed by shared couple state and reuse quick-message delivery, typing and online feedback. |
| Special days | Plans & Memories on Us | Occasions are derived from the shared couple state and supplied special dates. Creation and deletion use the existing services. Calendar links, reminders and Daily links use existing handlers. |
| Bucket list | Plans & Memories on Us | BucketRepo applies local creates, updates and tombstones through LocalDatabase and SyncQueue. The remote listener reconciles its snapshot with pending records. Order is local per identity. Filters and editor drafts are component state. |
| Love notes | Love Letters on Us | LoveNotesRepo queues local creates, edits and deletions. The remote listener reconciles pending local records. Create and edit drafts are component state. The existing inspiration action uses the configured AI service. |
| Secret whisper | Whisper Chat | MessagingEngine reads and queues local messages, attachments, edits, reactions and delivery changes. A local subscription and remote conversation subscription feed the thread. Legacy conversation state is merged and filtered by retention. The fullscreen modal preserves its message window, attachments and internal back handling. |

LocalDatabase uses Dexie on the web and SQLite on Android. SyncQueue, SyncEngine and ConflictResolver own replay and reconciliation. The redesign should leave those services, Firestore schemas, authentication and native integrations intact.

## Navigation and risks

- Keep one Us state owner so edits, optimistic changes and subscriptions survive screen changes. Render only the selected feature and scope feature-only subscriptions where possible.
- Keep the global tab owner in App. Soundtrack, Direct Signal and Whisper use the existing Us history layer. The hero contains the four shortcuts and an inline Connection section for moods, device and location status, and pings. The top bar opens profile settings from the title and notification settings from the bell. Today’s check-ins, Daily Moments, Plans & Memories and Love Letters follow the hero on Us. Layout editing reorders those three sections and preserves the existing per-user storage. The current events, soundtrack and messages are available in Plans & Memories, Soundtrack and Whisper Chat.
- Render Special Days and Bucket List together inside Plans & Memories on Us. Keep the editors’ drafts in the Us state owner so opening and closing a focused feature preserves them.
- Preserve Whisper's existing internal back behavior for the profile sheet, attachment viewer and selection.
- Verify that leaving Soundtrack releases the player, back does not reset the global tab, and the dashboard never renders private location details when sharing is off.
- Baseline Git status is clean on main, 131 commits ahead of origin/main. Baseline npm test passed 51 of 51.
