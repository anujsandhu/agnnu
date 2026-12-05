# Us premium redesign report

The light dashboard uses a pastel-sky hero behind the couple’s real avatars, an ivory and rose palette, and an italic serif greeting. Each partner’s photo uses the existing media cache and an initials fallback. The hero shows relationship days, greeting and sync status over the sky image. Its body contains the four shortcuts and the Connection section with both moods, presence, location when available, battery and pings. The simplified header pairs the couple title with a bell that opens notification settings. Charcoal uses the same sky image with a darker overlay.

The four top shortcuts, four global tabs and Connection actions use the same clay family. The 18 transparent icons are stored under `public/icons/premium/` and `src/assets/premium/`. The dock icons are embedded in the application bundle so they remain available offline. The pastel-cloud image is stored at `public/us-cards/editorial-sky.webp`.

The Connection area shows the two moods joined by a stitched line. The latest ping appears in a threaded bubble, and the mood picker selects a preset or saves and selects a custom mood. Today’s check-ins, Daily Moments, Plans & Memories and Love Letters follow the hero. Daily Moments and Love Letters each have one heading, and the cards use the same outline and corner radius. Upcoming events are listed in Special Days. The editor controls already supported by those features remain available.

[Before](us-redesign/00-before-dashboard.png) · [Ivory](us-redesign/01-dashboard.png) · [Charcoal](us-redesign/10-midnight-dashboard.png) · [320 px](us-redesign/11-dashboard-320.png) · [Plans & Memories](us-redesign/06-plans-memories.png) · [Connection thread](us-redesign/02-connection.png) · [Mood picker](us-redesign/12-mood-picker.png)

The Us JavaScript chunk was 74,289 bytes before and 68,094 bytes after. Gzip size was 18,874 to 18,935 bytes, plus 2,592 bytes of Us CSS. Whisper Chat’s lazy JavaScript chunk changed from 8,803 to 8,857 bytes gzip. The pastel sky image adds 5,372 bytes. In one local Chromium run, clicks reached the Soundtrack and Direct Signal headings in 37 and 45 ms. The first Whisper opening, including lazy rendering, took 373 ms. These are single-run local timings with no device or network benchmark.

See [redesign acceptance](US_PAGE_REDESIGN_ACCEPTANCE.md) for every changed component, screenshot, browser and Android test result, asset details and verification limits.
