# DEEPSEEK MASTER PROMPT — CLAWLINK WA
## Autonomous engineering brief, product requirements, testing protocol and delivery roadmap

You are taking over engineering of ClawLink WA. Treat this document as the primary task brief. Do not ask the user to repeat the product vision. Inspect the existing repository and implement the roadmap in order, preserving the current design and all existing work.

## 1. Mission

Finish ClawLink as a polished, reliable Android messaging app built around the real WhatsApp account already linked through WhatsApp Web. The app is an Android WebView wrapper with a Kotlin native bridge and a web UI. It must interact with the actual WhatsApp Web runtime—not a mock chat database or fabricated demo state—while retaining the app's current visual identity and layout.

The priority is a stable, usable Android app with correct WhatsApp-backed conversations, media, navigation, settings, and polished system bars. Do not replace the current UI with a new template or redesign it from scratch. Improve the existing components and styles incrementally.

## 2. Project locations and environment

- Handoff workspace (work here): `/home/airgyl/Desktop/Workspace/Build Workspace/Collaborations/clawlink-wa-deepseek-handoff`
- Original workspace (reference only; do not modify unless the user explicitly asks): `/home/airgyl/Desktop/Workspace/Build Workspace/Collaborations/clawlink-wa`
- Android project: `android/`
- Application ID: `app.waweb.local`
- Android SDK: `/home/airgyl/Android/Sdk`
- ADB: `/home/airgyl/Android/Sdk/platform-tools/adb`
- Test device: Motorola Moto G Stylus (2023), Android 14. It may be connected over wireless ADB; enumerate devices before assuming it is available.
- Existing Notion handoff / product record: https://app.notion.com/43ab4cdafc4081588585d97958085e63
- Read `README.md`, `HOW_IT_WORKS.md`, this file, and `DEEPSEEK_HANDOFF.md` before editing.

The handoff contains existing uncommitted source modifications and Git history. Preserve all of them. `android/local.properties` and generated build caches were excluded; create a local-only SDK path file if required. Never copy WhatsApp session data, cookies, account credentials, API keys, or other secrets into another folder, logs, screenshots, Git, or reports.

## 3. Non-negotiable engineering rules

1. Inspect before editing. Start with `git status --short`, recent commits, project docs, source structure, and existing tests.
2. Never run destructive Git operations: no `reset --hard`, `clean`, forced checkout, or overwriting user changes.
3. Never uninstall the app, clear app data, clear WebView cookies/storage, unlink WhatsApp, or invalidate the current session as a troubleshooting shortcut.
4. Never contact arbitrary people. Do not send messages, media, reactions, calls, status updates, or group/channel posts during testing. Only a conclusively verified self-chat may be used for a test, and only when it is safe and explicitly authorized. If self-chat cannot be identified with exact account identity/ID evidence, do not send anything.
5. Never type or paste passwords, verification codes, API keys, or other credentials into app text fields. Never expose phone numbers, full WhatsApp IDs, LIDs, cookies, tokens, or message contents in debug logs or screenshots shared outside the local test environment.
6. Use the real installed Android app and real WhatsApp Web session for integration tests. A browser preview, mocked adapter, unit test, or screenshot of a static page is not proof of device integration.
7. Do not invent WhatsApp internal APIs. Inspect the runtime modules and helper implementations before using them. Internal WhatsApp Web APIs can change; isolate them behind an adapter, guard missing modules, and fail gracefully.
8. Keep the current ClawLink design language, navigation, typography, spacing, wallpapers, icon treatment, and interaction patterns. Do not wholesale replace the UI or import unrelated React components. Adapt reusable ideas to the existing HTML/CSS/JS and Kotlin architecture.
9. Build and run tests after each meaningful phase. Fix regressions before moving on.
10. Do not commit or push unless the user explicitly requests it. Keep a clear change log and update the Notion handoff page when a phase is completed.
11. Work autonomously. Make reasonable engineering decisions, document assumptions, and ask only when blocked by a genuinely necessary user decision.
12. Distinguish verified, partially verified, unverified, and blocked features in all status notes. Never describe a feature as complete solely because code compiles.

## 4. Architecture to understand and preserve

- Android native shell: Kotlin Activity, WebView, Android lifecycle, permissions, status/navigation bars, JavaScript interface.
- Web app: HTML/CSS/JavaScript under `android/app/src/main/assets/app/`.
- WhatsApp integration adapter: `android/app/src/main/assets/wa_boot.js` and related helper scripts such as `wa_utils.js`.
- Native bridge and persistence: Kotlin files under `android/app/src/main/java/app/waweb/local/`, including `AppBridge.kt`, `MainActivity.kt`, and `WhatsAppEngine.kt`.
- The WhatsApp Web page is the source of truth for live contacts, chats, messages, groups, channels, message status and media. Native storage is a local cache/settings layer, not an independent source of fake WhatsApp content.
- The JavaScript bridge must expose the exact method overloads called from JavaScript. Kotlin default arguments do not automatically create JavaScript-visible overloads; use explicit overloads or `@JvmOverloads` where appropriate and verify signatures.
- Preserve local SQLite/settings migration compatibility. Increment schema versions deliberately and provide safe migrations.

## 5. Real WhatsApp integration — required approach

The app must operate the user's actual linked WhatsApp Web session inside the app's WebView.

### 5.1 Establish the real runtime
- Launch the installed app on the physical Android device and confirm the WhatsApp Web page has loaded.
- Inspect WebView remote debugging targets via ADB/CDP when available. Use the actual WhatsApp Web target, not a local HTML preview.
- Inspect the current runtime's module loader and supported collections/helpers before making calls. Previously observed module examples include `WAWebCollections`, `WAWebConnModel`, `WAWebWidFactory`, and `WAWebChatLoadMessages`; treat these as discoveries to revalidate, not guaranteed permanent APIs.
- Determine the connected account identity internally without exposing its phone number or full ID in logs. Use the runtime's account model only for identity verification and safe test targeting.
- Confirm the current WhatsApp session remains linked before and after app restarts. Never force a QR relink if an existing session is present.

### 5.2 Data synchronization
- Implement a single well-defined adapter contract for chats, contacts, groups, channels, messages, message status, typing state, profile pictures, and media.
- Use actual WhatsApp models/events and official runtime helper functions where available. Avoid scraping rendered text from DOM when a model/event API exists.
- Handle asynchronous loading, pagination, network loss, reconnects, duplicate events, deleted messages, edits, reactions and ordering.
- Maintain stable message IDs and chat IDs. Merge updates idempotently; never duplicate messages when snapshots refresh.
- Distinguish personal chats, groups (`@g.us`), and channels/newsletters (`@newsletter`) using verified model metadata and IDs. Do not classify every object with truthy group metadata as a group.
- Resolve display names using actual chat/contact/group metadata (for example chat title, group subject, contact display/formatted name, push name or verified name). Do not show generic placeholders if a valid display name exists. Do not expose raw LIDs or numeric identifiers as a display name.
- Fetch avatars in bounded concurrency, cache them safely, refresh expiring WhatsApp CDN URLs, and show initials only when no image is available.
- Keep timestamps in the correct local timezone and distinguish message timestamp from last-activity timestamp.
- Support chat search and filters without changing the established layout.

### 5.3 Full message history
- Do not silently limit each chat to the latest 100 messages.
- Investigate the actual WhatsApp history loader and its loading state. A previous controlled probe found `WAWebChatLoadMessages.loadEarlierMsgs({chat, msgCollection})`; it added a message but stalled when the WebView was backgrounded. Re-test only in the foreground with timeout, loading-state observation, cancellation, and before/after message counts.
- Implement incremental history loading when the user scrolls toward the top, with an explicit loading indicator and deduplication.
- Do not issue unbounded history requests across every chat. Load older messages on demand or in carefully bounded batches.
- If WhatsApp does not expose older history for a chat, explain that limitation honestly in the UI rather than fabricating history.

### 5.4 Send/receive and message state
- Verify text, image, document, audio/voice note, video, sticker, location/contact card and other supported message types against the current WhatsApp runtime.
- Use WhatsApp's actual send methods and acknowledgements. A local optimistic bubble is not proof of delivery.
- Reflect sent, delivered and read status only from real message acknowledgement/status events. Do not infer blue ticks from elapsed time or local state.
- Handle quoted replies, edits, deletes, reactions, forwarding and message selection only where the adapter supports them reliably.
- Preserve optimistic UI while reconciling it with the authoritative WhatsApp message event.
- Show clear error/retry states when WhatsApp rejects or fails to send.
- Verify typing/composing state and pause state without causing excessive presence updates.
- Incoming and sent notification sounds must respect the user's settings and system audio state.

### 5.5 Media and stickers
- Media should render as media, never as raw base64 strings in message text or previews.
- Persist received media safely to app storage where permitted, with correct MIME type, file extension, thumbnail and open/share behaviour.
- Handle expired media URLs and failed downloads gracefully.
- Stickers: receive, render, send, download/save, favourite, organize into named collections, and support the existing sticker picker/library. Verify the entire flow on the real device.
- Sticker creation/editing from images (crop, transparent background/removal where supported) should be implemented as a separate safe workflow that does not corrupt original images.
- Voice notes: verify recording permissions, start/stop/cancel, playback, waveform/progress and actual WhatsApp delivery. Do not claim voice-note support until end-to-end tested.
- GIFs, polls, documents, video and other media types should be added incrementally, only after confirming the underlying WhatsApp capability and message model.

## 6. Screenshot-driven testing — mandatory

Testing must be visual and interactive, not just code inspection.

### 6.1 Capture the actual app
- Install updated builds with `adb install -r` so existing app data is preserved.
- Launch the app and capture screenshots from the physical device using ADB (for example `adb exec-out screencap -p`) or the available device screenshot mechanism.
- Save screenshots in a clearly named local test/evidence folder inside the handoff workspace, excluding private chat content when possible.
- Inspect the screenshots visually at full resolution. If a capture is ambiguous, repeat it. Do not claim a visual check based only on successful screenshot command output.
- Capture each important screen: chat list, open conversation, AI assistant, settings, sticker picker, attachment picker, group chat, channel view, modal/dialog, search/keyboard open, empty/loading/error states.
- Capture both light and dark themes if supported and both portrait and landscape if the app supports them.
- Capture multiple device widths/densities where possible; at minimum test the real Motorola device and browser viewport widths 320, 360, 390, 430, 768, 1024 and 1440 CSS px.

### 6.2 Interact with the app
- Actually tap, swipe, scroll, long-press, open/close menus, open/close modals, navigate back/forward, use search, open chats and return to the list.
- Test hamburger/overflow/drawer controls, all visible buttons, filters, tab transitions, keyboard behaviour and back handling.
- Verify no button is hidden behind system bars, floating navigation or keyboard.
- Test horizontal and vertical scrolling, including long conversations and media-heavy chats.
- Exercise form validation and cancel/close behaviour. Do not submit a real message or contact form that causes an external side effect.
- Use screenshots before and after fixes to prove visual improvements. Include a short note describing the exact device, screen, build and action tested.
- If the phone is actively in use or cannot be controlled reliably, stop device interaction and report the limitation; do not disrupt the user's activity.

### 6.3 Test matrix
For every page and important component, test:
- initial render and loading;
- normal content and empty state;
- tap and keyboard focus;
- scroll and swipe;
- open/close and back navigation;
- narrow and wide screen layout;
- light/dark theme;
- system status/navigation bars;
- network unavailable/reconnect where safe;
- app background/foreground and process restart;
- persistence after restart.

## 7. Android system bars and edge-to-edge appearance — high priority

This requirement is mandatory on every screen, not only the home screen.

### 7.1 Navigation bar (phone navigation icons area)
- The Android system navigation-bar background behind the phone's gesture/navigation icons must be transparent so the app's screen background visually continues behind it.
- It must not show an unwanted solid black, white, grey, or mismatched strip.
- Configure Android edge-to-edge correctly for the project's target SDK and supported Android versions. Inspect current Android APIs and existing theme before changing them.
- On modern Android, use the supported edge-to-edge APIs/window settings and correct system-bar contrast settings. For older supported versions, provide compatible fallbacks.
- Configure navigation bar color/transparency and contrast enforcement appropriately (for example, transparent navigation bar with navigation-bar contrast enforcement disabled where supported). Do not blindly copy API calls without checking SDK/API guards.
- Ensure gesture-navigation and three-button navigation modes both remain legible and functional. System navigation icons/handles must have sufficient contrast against the actual content behind them.
- Do not draw app controls underneath the system navigation affordance. Apply correct bottom insets to the app's content and floating dock so controls remain tappable.
- Do not add a fake CSS navigation bar to imitate Android's system bar.

### 7.2 Status bar
- The status bar must blend seamlessly with the background of the screen currently being viewed. It must update on every tab, page, modal/fullscreen transition, and theme change.
- Avoid a fixed global status-bar colour if screens use different backgrounds.
- Prefer drawing the app edge-to-edge behind the status bar, with the screen's real background extending underneath. If that is not compatible with the current architecture, synchronize the native status bar colour with the active screen's computed background.
- Status-bar icons (light/dark appearance) must automatically use a contrasting mode based on the current screen background. Ensure clock, battery and notification icons remain readable.
- Use a robust bridge/event contract between web UI and native Activity if the native layer needs the active screen background or brightness preference. Debounce updates and handle navigation transitions without flashing.
- Avoid transparent status bar over a background where text/icons become invisible. Transparency is required only when the content behind it provides adequate contrast.
- Include safe-area top insets so the app's own header is not obscured. Use CSS `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` where appropriate, coordinated with Android WindowInsets to avoid double padding.
- Test the status and navigation bars on every major screen and theme, using actual device screenshots. Check both light and dark status icon modes.

### 7.3 Acceptance criteria for system bars
- Chat list: status bar blends with the chat-list/header background; navigation area shows the same visual background as the screen.
- Conversation: status bar blends with the conversation header/background; navigation area remains visually continuous with the conversation screen.
- AI assistant: same behaviour using the AI page's background.
- Settings and modal pages: bars update to match those pages, not the previous tab.
- Theme switch: bar backgrounds and icon contrast update immediately.
- Keyboard open: navigation/IME insets do not create a blank strip, overlap composer, or move the dock unpredictably.
- Gesture and three-button modes: controls remain visible, tappable and readable.
- Rotation/relaunch: no stale bar colour or icon appearance.

## 8. Preserve and complete the existing design

The current UI is the design reference. Inspect the existing CSS and the V2 reference resources already imported before changing appearance. Keep:
- current ClawLink brand identity and overall layout;
- current compact chat list, search and filter chips;
- current floating bottom navigation/dock behaviour;
- current conversation header, contact avatar and message bubbles;
- current AI assistant full-screen conversation/composer treatment;
- existing wallpapers and wallpaper settings;
- current sound preferences and typing indicator;
- sticker UI and imported visual assets.

Do not make arbitrary changes to spacing, colours, typography, rounded corners, icons, shadows, animations or navigation. If a change is needed for usability, make the smallest consistent change and capture before/after screenshots. Fix responsiveness without hiding essential controls. All tap targets must be usable on a phone.

## 9. Feature roadmap and execution order

### Phase 0 — Takeover and baseline
- Read all project docs and inspect Git status/history.
- Inventory all UI screens, native bridge methods, adapter events, database schema and existing features.
- Build and run existing unit tests before changes.
- Install current APK with data-preserving replacement and capture baseline screenshots.
- Create a feature matrix with status: verified, partial, unverified, missing, blocked.
- Record baseline build version/hash and preserve all existing changes.

Exit criteria: reproducible build; tests pass; baseline evidence exists; current WhatsApp session remains intact.

### Phase 1 — Native system bars and responsive foundation
- Implement correct edge-to-edge, transparent navigation area and dynamic status-bar blending.
- Audit Android WindowInsets and CSS safe-area handling.
- Test all screens, themes, keyboard states, gesture and three-button navigation.
- Fix overflow, scrolling, touch targets, back navigation, hidden buttons and keyboard overlap while preserving the design.

Exit criteria: all system-bar acceptance criteria pass on the physical phone with screenshots.

### Phase 2 — WhatsApp runtime and synchronization reliability
- Validate real session detection and persistence.
- Formalize adapter events/data contract.
- Correct chat/contact/group/channel identity and classification.
- Verify avatar fetching/caching.
- Implement stable chat and message sync, deduplication, reconnect and error handling.
- Implement on-demand older message history with robust loading state.
- Ensure local cache never invents or overwrites WhatsApp data.

Exit criteria: chat list, identities, avatars, timestamps and history behave consistently against the live account.

### Phase 3 — Messaging and delivery status
- Verify text sending bridge overloads and actual acknowledgements.
- Verify inbound messages and real status transitions.
- Verify reply/quote, reactions, edits, deletes and forwarding where supported.
- Verify typing indicators and composing state.
- Add robust failure/retry states.

Exit criteria: end-to-end messaging proven only with safe self-chat or inbound messages; no arbitrary contacts used.

### Phase 4 — Attachments, media, stickers and voice
- Fix image/document/video/audio rendering and persistence.
- Ensure no base64 leaks into text.
- Finish sticker receive/send/save/favourites/collections.
- Verify voice note recording/playback/delivery.
- Add GIFs, polls and other formats only after runtime support is proven.
- Add permission denial and media download failure states.

Exit criteria: each supported media type has real inbound/outbound test evidence, or is explicitly labelled unsupported/unverified.

### Phase 5 — Groups, channels, contacts and chat tools
- Correct group names, subjects, participants and avatars.
- Verify channel/newsletter discovery and rendering using real channel models.
- Complete chat menu/three-dot actions; remove dead menu items.
- Verify contact details, pin/archive/mute/unread/search/filter actions where supported.
- Ensure no action appears functional if its adapter/native implementation is missing.

Exit criteria: all visible actions work or are clearly disabled with a reason; group/channel data comes from WhatsApp.

### Phase 6 — Settings and personalization
- Audit every settings item and connect it to real native persistence.
- Verify keyword rules, quick replies, scheduled messages and wallpaper settings.
- Verify sound settings, theme/accent settings, privacy and notification preferences.
- Confirm state survives process restart.
- Scheduled sending must be transparent to the user, require explicit scheduling, and use actual WhatsApp acknowledgement before marking sent. Recover interrupted sends carefully and avoid duplicate sends.
- Do not add settings toggles that are cosmetic only.

Exit criteria: all visible settings are functional, persistent and accurately described.

### Phase 7 — AI assistant and integrations
- Verify AI assistant UI and native/backend bridge.
- Verify attachment support in AI chat if exposed.
- Ensure message logs and integrations are opt-in, transparent and privacy-safe.
- Do not send AI-generated WhatsApp messages automatically unless the user explicitly enables and configures that behaviour.
- Clearly distinguish local assistant conversation from actual WhatsApp conversations.
- Do not expose provider keys or account data to the WebView.

Exit criteria: AI tools are stable, secure, and cannot silently send or leak private data.

### Phase 8 — Full regression, performance and release
- Run unit tests, JS syntax checks, lint/static checks available in the project, and Gradle build.
- Test on physical Android device, all screens and key interaction paths.
- Test cold start, warm start, background/foreground, network loss/reconnect and process recreation.
- Check memory, WebView performance, long chat rendering, avatar/media loading and battery impact.
- Review permissions, privacy, logs, exported components and Android manifest.
- Produce a debug APK and, only if signing configuration is deliberately provided, a release APK.
- Record APK path, package ID, version, build time, file size and SHA-256.
- Keep screenshots and a concise test report in the handoff folder.
- Update Notion with completed phases, unresolved issues and exact artifact paths.

Exit criteria: no known critical regressions; all claims backed by evidence; user can install the APK; no secrets/session data included.

## 10. Required test and build commands

From the Android project:
```sh
./gradlew testDebugUnitTest assembleDebug --no-daemon
```

JavaScript syntax checks:
```sh
node --check app/src/main/assets/app/app.js
node --check app/src/main/assets/wa_boot.js
node --check app/src/main/assets/wa_utils.js
```

From repository root:
```sh
git status --short
git diff --check
```

Use the actual repository-relative paths and confirm commands from the correct working directory. Do not claim tests passed unless you read the command result and exit status.

## 11. Definition of done

The project is not done merely because it builds. It is done when:
- The real linked WhatsApp session loads and persists without re-pairing.
- Chat list, names, groups, channels, avatars, messages and timestamps reflect real WhatsApp data.
- History loads safely and does not stop arbitrarily at 100 messages where older history is available.
- Supported text and media send/receive flows work with real WhatsApp acknowledgements.
- Message states are accurate.
- Stickers, voice notes and attachments work end-to-end or are explicitly identified as unsupported.
- Every visible button/menu/setting works or is honestly disabled.
- Existing design is preserved and responsive.
- The Android navigation icon area is transparent and visually continuous with the current screen background.
- The status bar always blends with the current screen background and uses readable contrasting icons.
- Screenshots prove the above on the actual Android phone.
- Tests/build pass, no secrets/session data were copied, and no unauthorized messages were sent.

## 12. First actions for DeepSeek

Start now, in this order:
1. Confirm the working directory is the handoff folder—not the original.
2. Read this document, `DEEPSEEK_HANDOFF.md`, `README.md`, and `HOW_IT_WORKS.md`.
3. Run `git status --short`; preserve all pre-existing modifications and untracked assets.
4. Inspect current implementation of `MainActivity.kt`, `styles.xml`, `app.css`, `index.html`, and navigation/tab switching code to understand system-bar handling.
5. Build/test baseline and inspect the real phone's current screen using screenshots.
6. Prioritize Phase 1 system bars and responsive foundation, then proceed phase by phase without replacing the design.
7. After each phase, test on the real phone, capture and inspect screenshots, record evidence, and update this roadmap's status in a separate progress section or companion log.
8. Continue with the highest-priority incomplete feature. Do not stop after writing a plan or merely describing work.

The user wants execution, not another proposal. Make progress until a real blocker or a verified milestone is reached.
