# ClawLink Feature Roadmap — Full WhatsApp Experience + Personal AI

Updated: 2026-12-20
Source of truth: this Android project. WhatsApp Web/Baileys remains the current transport; Cloud API migration is explicitly deferred.

## Product-wide acceptance rules
- Preserve the existing WhatsApp linked session, local database, settings, media and uncommitted source changes. All database changes must be additive migrations.
- All bundled UI imagery/audio must be local assets. User-selected media remains in its original local location when a Storage Access Framework URI can be retained.
- Background work must use Android-supported foreground services, notifications and wake policies. Explain Android battery/OEM restrictions; never promise playback while the OS force-stops the app.
- No AI auto-send or read-state side effect without a clear user-controlled setting and per-chat/global emergency stop. Read receipts and marking messages read must match explicit user configuration.
- Every feature needs unit tests, JavaScript syntax checks, build verification, and device checks. Do not call a feature complete based only on compilation.

## Feature inventory and implementation plan

### P0 — Foundation and safe data contracts
1. **Contact identity and persistent custom avatars** — contact-specific user override takes precedence over WhatsApp's fetched photo; WhatsApp updates must never overwrite a user-selected override. Keep fallback placeholders until a real photo exists. Back up/export the override map.
2. **Contact intelligence notes** — durable per-contact notes, last-analysed message cursor, user-selected analysis window, and clear/reset controls. Notes are context, not a substitute for source messages.
3. **Typing-duration telemetry** — measure from WhatsApp typing presence to message arrival; expire after 10 minutes; display a compact duration on the matching incoming bubble. Handle missing/stale presence honestly.

### P1 — Voice and attention (high priority)
4. **Read unread chat aloud** — per-chat voice control, unread queue, progress/read-count updates, distinct narration styles for message text vs sticker/media descriptions, pause/resume/stop.
5. **Live reading** — optional per-chat live narration of incoming messages, background playback, persistent foreground notification and explicit controls. Read receipts are a separate opt-in setting; narration must not silently alter WhatsApp read state.
6. **Read a full dialogue** — user-selectable start point (beginning, date, or recent window), speaker distinction, third narration style for AI-generated descriptions.
7. **Periodic AI attention scan** — scheduled scan of new messages against user profile/schedule and Obsidian context; two alert levels (Needs attention / Serious attention), custom local alert audio, dedupe and quiet hours. AI must cite the message/reason in the alert.

### P2 — AI suggestions and human-like boundaries
8. **AI reply suggestions in composer** — suggestion appears as editable draft; clear with X and type freely. Context window selectable from beginning/date/recent period. Store/update per-contact notes incrementally and show last-analysed position.
9. **Personal assistant schedule and conversation boundaries** — schedule/bedtime/busy windows, periodic local-time checks, conversation duration awareness, graceful pause/goodnight/away messages, and a no-reply-needed decision. Existing owner rules remain authoritative.
10. **Human-paced outbound AI delivery** — variable start delay and segmented typing pauses based on message length and configured bounds. Must remain transparent, cancellable, and disabled for urgent/manual messages; never impersonate exact human behaviour or conceal that automation is enabled where disclosure is required.

### P3 — Interface and media personalization
11. **Customize interface (chat three-dot menu)** — one entry for background image/video, apply to this chat or all chats, sent/received bubble colors, AI-active composer glow color, and sent/read tick colors including custom picker. Persist per-chat overrides and global defaults. Remove wallpaper/video controls from Settings.
12. **Background audio and Sounds settings** — user-selected single track or playlist from a local folder, no copying into app storage; loop on app open with clear pause/stop and lifecycle controls. Central Sounds section supports global mute and per-event custom sounds.
13. **Custom launcher icon** — choose from bundled/local user icons using Android activity-alias/icon resources; show launcher refresh caveats.

### P4 — Durable sticker storage and release hardening
14. **Saved sticker folder** — app-owned durable sticker directory and manifest, import/favorite/named folders, backup/restore and uninstall/reinstall recovery through explicit export/backup. Important: app-private files are removed on uninstall, so survival requires user-selected SAF folder or exported archive; do not claim otherwise.
15. **Regression, privacy and release audit** — permissions, background restrictions, battery optimization, offline mode, session retention, accessibility, localization, migration/backup restore, device matrix and user acceptance.

## Delivery sequence
- Sprint A (now): roadmap + typing-duration foundation; audit existing avatar/note/sticker/wallpaper capabilities before duplicating them.
- Sprint B: Android narration engine and foreground media playback service; unread queue and full-dialogue playback.
- Sprint C: live reading, read-state policy and periodic attention scan/alerts.
- Sprint D: incremental contact notes and editable AI suggestions with configurable context window.
- Sprint E: schedule-aware assistant and bounded human-paced send queue.
- Sprint F: chat interface customizer, sound manager, local background music and launcher icon picker.
- Sprint G: durable sticker vault, backup/restore, full device QA and release.

## Current status
- Roadmap created.
- Sprint A first slice implemented and built: incoming typing duration is attached to the matching message bubble, persists locally (bounded to 500 records), and expires after 10 minutes. Live WhatsApp device verification is still pending. This is not completion of the full feature set.
- Existing schema already includes chat notes, chat avatar data, contact avatar data and saved messages. Audit/reuse these rather than introducing duplicate storage.

## Sprint B — live incoming-message narration — 2026-12-20

### Implemented

- Added a Live reading toggle beside the selected-chat narration control.
- Live-reading preference is stored natively in app-private preferences and survives activity recreation/app relaunch.
- Incoming fresh WhatsApp messages are forwarded from the native message-ingestion path directly to the narration foreground service; this does not depend on the chat screen being open or JavaScript rendering the message event.
- Added an append-only narration queue action so incoming messages do not clear or interrupt the current spoken segment.
- When live mode is enabled and the queue empties, the foreground service remains active and waits for the next incoming message. Turning live mode off drains already queued items and then stops the service. The notification Stop action disables live mode and stops playback immediately.
- Media and sticker messages receive a concise fallback description when no richer media description is available.
- Existing selected-chat narration remains available separately.

### Verification

- `node --check android/app/src/main/assets/app/app.js`: passed.
- `git diff --check`: passed.
- `testDebugUnitTest assembleDebug`: BUILD SUCCESSFUL.
- 25 unit tests passed, 0 failures/errors (9 archive/assistant, 5 chat merge, 11 reply policy).
- Installed the new APK with `adb install -r` on the Moto G Stylus 2023; existing app data and WhatsApp session were preserved. App was force-stopped/relaunched successfully; no app fatal exception was present in the checked log window.
- Release APK copies and SHA-256 files refreshed. SHA-256: `ddebb2fdac75117c04fd52c5dbf3e8f00e1c1ca81c47b15111f6c6cf35a99db2`.

### Remaining verification / limitations

- Live TTS with an actual linked WhatsApp account, incoming messages while the screen is off, OEM battery restrictions, and notification controls still require end-to-end device testing.
- Sprint B follow-up now adds per-message `narration_pending` state (schema v9). Only newly ingested incoming messages are queued as pending; historical/synced messages are not falsely treated as unread.
- The selected-chat speaker control now narrates only pending unread messages. Each message is removed from ClawLink's local unread count only after Android TTS reports successful completion. TTS errors and user stop leave the message pending for retry.
- This is a local ClawLink unread-count update only. It does not send WhatsApp read receipts or mark messages read on WhatsApp. Opening a chat still follows the app's existing chat-open read behavior.
- Full AI image/sticker understanding remains a separate enhancement.
- The current fallback descriptions do not perform full AI image/sticker understanding. That remains a separate enhancement.
- No WhatsApp messages were sent; no session data was cleared; no commit or push was performed.


### Sprint B — per-message unread narration — 2026-12-20

#### Implemented

- Added additive SQLite schema v9 column `messages.narration_pending`; fresh incoming-message inserts set it, while synced history/outgoing messages do not. Existing user data is preserved by an additive migration.
- Added a per-chat pending narration query and changed the chat speaker button to read only unread incoming items, in chronological order.
- Narration queue items retain their message/chat identifiers. After TTS successfully finishes an item, ClawLink clears that item's pending flag and decrements that chat's local unread count by one (clamped at zero).
- TTS errors, explicit stop, and queued-but-not-yet-spoken messages remain pending. No WhatsApp read receipt is sent by this feature.

#### Verification

- `testDebugUnitTest assembleDebug`: BUILD SUCCESSFUL.
- `node --check android/app/src/main/assets/app/app.js`: passed.
- `git diff --check`: passed.
- APK installed successfully using `adb install -r`; app relaunched and no fatal application exception appeared in the inspected log window.
- SHA-256: `160ead1a33b530b86c420759c5a80c9e59d93ea458981be4479d7d6ecf13d212`.

#### Not yet verified

- Real linked-account narration, screen-off delivery, OEM battery behavior, and live read-count updates require a real incoming-message test. No WhatsApp messages were sent during this work.

### Sprint B — playback controls — 2026-12-20

- Added in-app Pause, Resume and Skip controls plus matching persistent-notification actions.
- Pause preserves the currently spoken message as pending; resuming restarts that message.
- Skip advances this playback session without marking the skipped message narrated or decrementing the local unread count. It remains eligible for a later narration attempt.
- Stop continues to leave unfinished and queued items pending.
- Verification: Gradle unit tests and debug APK build passed; JavaScript syntax and `git diff --check` passed.
- Device install was not possible in this run because `adb` is unavailable in the connected computer shell. Real TTS/WhatsApp testing remains outstanding.

### Sprint C — intelligent attention, first implementation slice — 2026-12-20

- Added Settings → Automation → Intelligent attention with an explicit master switch (off by default) and a group-chat inclusion switch.
- New incoming messages are checked locally at ingestion time using deterministic urgency, payment-risk, emergency, question, deadline and follow-up patterns. No message text is sent to an AI provider for this feature, and detected message content is not copied into the notification.
- Added separate Android notification channels: Needs attention and Serious attention.
- Alerts respect the existing Quiet hours schedule, can exclude group messages, and suppress duplicate message IDs with a bounded 500-ID local history.
- Notifications open ClawLink; the current build carries the chat ID in the launch intent. Deep-linking directly into the relevant conversation still needs UI-side completion/verification.
- Unit tests cover severity, questions/deadlines, ordinary messages, case-insensitivity and input bounds.
- Verification: 29 unit tests passed; `testDebugUnitTest assembleDebug` BUILD SUCCESSFUL; JavaScript syntax and `git diff --check` passed.
- Installed with the absolute Android SDK ADB path using `adb install -r`; launched on the Moto G Stylus 2023. No fatal app exception appeared in the inspected log window.
- Latest debug APK SHA-256: `03095bd720b0b653c4d12d498fda070fe1469deca86e7dc203f855e9752e8d92`.

This is an event-driven first slice, not yet the complete scheduled/periodic AI attention scanner. User-configurable custom alert sounds, escalation/aggregation, periodic summaries, stronger contextual prioritisation, and direct chat deep-link handling remain outstanding. Actual notification delivery and relevance need real incoming WhatsApp message tests. No WhatsApp messages were sent; session data was preserved; no commit or push was made.

### Sprint C — notification navigation completion — 2026-12-20

- Attention notification taps now pass the originating chat ID into MainActivity; the web UI opens that conversation after startup.
- This deep-link path compiles and app smoke launch passes; tapping an actual generated attention notification still needs an end-to-end test.

### Sprint D — contact intelligence, first implementation slice — 2026-12-20

- Added a Contact intelligence profile action to each chat's options menu.
- Profiles support up to 12 tags/interests and 4,000 characters of locally stored context/notes, using the existing chats table fields and updateChatMeta bridge. No database migration was needed.
- Profile editor supports reviewing, editing and saving existing data; notes are local and are not automatically inferred or sent to an AI provider.
- Added privacy guidance in the UI to avoid storing sensitive personal details.
- Still outstanding: explicit AI context injection with user control, automatically generated conversation summaries/topics, preference extraction with confirmation, communication-style observations, profile export/import, and group-member profiles.

### Verification — 2026-12-20 follow-up

- `node --check android/app/src/main/assets/app/app.js` passed.
- `git diff --check` passed.
- `testDebugUnitTest assembleDebug` succeeded; 29 unit tests, zero failures/errors.
- Latest APK installed with `adb install -r` on the Moto G Stylus 2023; app process remained running after launch; no fatal application exception found in inspected log window.
- Latest debug APK SHA-256: `69b449a11bc0f037c452c2ff799ede20fe7ada9d0d55c84b873fce8da5a29189`.
- No WhatsApp messages were sent, no session data was cleared, and no commit/push was made.


### Sprint D — approved contact context and reviewed summaries — 2026-12-20

- Added additive SQLite schema v10 field `chats.ai_context_enabled`; migration defaults every existing contact to OFF.
- Contact intelligence editor now includes an explicit per-contact “Use this profile in AI replies” opt-in. The setting is saved locally and returned in chat metadata.
- Automated AI replies retrieve labels/notes only for the current chat when that contact has opted in. The profile is appended as bounded, clearly delimited untrusted reference data; embedded instructions in notes are explicitly not to be followed. No other chats' profiles are included.
- Existing conversation summary generation now opens an editable review step. The summary is stored in contact notes only after the user presses “Save to contact notes”; discard leaves the profile unchanged. AI context use remains a separate opt-in.

#### Verification

- `node --check android/app/src/main/assets/app/app.js` and `git diff --check`: passed.
- `testDebugUnitTest assembleDebug`: BUILD SUCCESSFUL; 29 existing unit tests passed.
- Installed with `adb install -r` on the connected Moto G Stylus 2023; app launched. No fatal app exception appeared in the inspected log window.
- Latest debug APK SHA-256: `28035502833e65419f3c68ffc60d5f40ef2629f71e97e189a1d12e55b2177982`.
- Real provider-call confirmation and visual interaction of the new editor/summary confirmation still need an end-to-end UI test. No WhatsApp messages were sent; app data/session preserved; no commit or push.


### Sprint D — contact-context safeguards and verification — 2026-12-20

- Extracted the profile prompt builder into `ContactProfileContext` so its behavior can be unit-tested independently.
- Added six tests covering default-off exclusion, empty profiles, explicit untrusted delimiters, bounded fields/control-character filtering, delimiter-closure attempts, and malicious instruction text remaining within the reference boundary.
- Added delimiter neutralization (`<` / `>` in profile fields are converted to lookalike characters) so stored notes cannot terminate the surrounding reference block.
- Confirmed the same opt-in profile context is used for generated reply/follow-up drafts as well as automatic incoming-message replies. Summary and translation requests do not receive contact notes.

#### Verification

- Unit tests: 35 passed, 0 failures/errors (previous 29 + 6 contact-context tests).
- `node --check`, `git diff --check`, and `testDebugUnitTest assembleDebug`: passed.
- Installed via `adb install -r` on Moto G Stylus 2023 and relaunched. SQLite reports schema user_version 10 and the new `ai_context_enabled` column; no fatal exception or SQLite migration error appeared in inspected logs.
- Latest debug APK SHA-256: `9b78d11ef613cd3ed2045c0871d8dca0a9cf89c00c748730fd8a2a09ab3a3954`.
- The device currently has no linked conversations, so the contact editor/summary UI and live provider request were not exercised against a real chat. No session data was cleared, no messages sent, no commit or push.

### Sprint D — topic and explicit-preference review — 2026-12-20

- Expanded the conversation-summary generation prompt into a structured contact-intelligence review with sections for conversation summary, topics discussed, explicit preferences, decisions/commitments, and open questions/next steps.
- The extraction rules require directly stated preferences, distinguish confirmed commitments from possibilities, reject guesses/one-off requests/jokes as durable preferences, prohibit sensitive-trait inference, and require a clear “None clearly stated” result when no preference is evidenced.
- Updated the review modal to identify the output as contact insights and remind the user to verify it. The existing explicit save action remains the only way to append the reviewed text to contact notes; AI context remains separately opt-in.
- Verification: JavaScript syntax and `git diff --check` passed; Gradle unit tests and debug APK build succeeded; 35 tests passed with 0 failures/errors. Installed using `adb install -r` and relaunched on the Moto G Stylus 2023; process remained running. Release APKs and SHA-256 sidecars refreshed.
- Latest APK SHA-256: `46bade74d2fffcc0cd350805bf62a85d3650e46d47db45ca741388e0c6bb459c`.
- Live provider output and modal interaction remain unverified because the device has no linked conversations. No messages were sent, no app data/session was cleared, and no commit/push was made.
