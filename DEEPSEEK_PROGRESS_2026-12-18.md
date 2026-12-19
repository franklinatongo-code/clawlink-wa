# ClawLink WA — continuation progress
Updated: 2026-12-18 22:50 UTC

## Where DeepSeek stopped

The OpenCode session named `Greeting` was using `opencode/deepseek-v4.1-flash-free`. Its last turn repeatedly failed with provider `provider.free-limit` (HTTP 429: free usage limit reached). The subsequent retry attempts did not produce a successful continuation; the OpenCode log later recorded an invalid Authorization header. The session's last substantive engineering thought was to implement/finish:
- AI assistant image and document attachments;
- Channels;
- custom contact/group/channel filters and an AI reply scope restricted to a chosen filter;
- more natural typing duration;
- Obsidian/vault context;
- message logging;
- profile pictures;
- chat export/import.

DeepSeek had already changed the handoff source before the provider stopped. Those changes were not all built or device-verified at the time. Do not assume every item in that list is complete.

## Work completed in this continuation

1. Read the saved OpenCode session record and the ClawLink Notion handoff. Confirmed the session stopped on provider limits rather than a source-code failure.
2. Inspected the handoff repository and preserved all existing modifications and untracked files. No reset, clean, commit, or push.
3. Ran JavaScript syntax checks for `app.js`, `wa_boot.js`, and `wa_utils.js`.
4. Ran `./gradlew testDebugUnitTest assembleDebug --no-daemon`: BUILD SUCCESSFUL. Unit test report: 7 tests, 0 failures, 0 errors.
5. Found a concrete display-name bug: WhatsApp's current contact models expose important names as `__x_name`, `__x_pushname`, `__x_verifiedName`, and `__x_shortName`; the adapter only checked their unprefixed counterparts. Added those actual runtime fields to contact title resolution and broadened group-metadata title fallbacks.
6. Installed the updated APK with `adb install -r` on the Motorola Moto G Stylus (2023), Android 14. Existing app data and WhatsApp session were preserved. No messages were sent.
7. Captured and visually inspected the real device's chat-list screenshot. Group titles now render as their real WhatsApp names rather than generic “WhatsApp group” labels; several contact/business names also resolve. Existing avatars remain visible. The home screen status bar blends with the dark screen background. A prior real group-conversation screenshot in `test-evidence/phase1-latest/` shows the conversation wallpaper continuing behind the transparent system navigation area.
8. Verified the actual WhatsApp Web page opens in the app and displays the linked account's real WhatsApp conversation list. This was a read-only check; no messages were sent.
9. Ran `git diff --check`: passed.
10. Copied the latest tested debug APK to `releases/ClawLink-Android-debug-latest.apk` and wrote its SHA-256 file.

## Latest build

- APK: `releases/ClawLink-Android-debug-latest.apk`
- Package: `app.waweb.local`
- Size: 11 MB (exact byte size can be checked with `stat`)
- SHA-256: `174a722551bfd78341ede498fc2da98b10347c6098138786ca706d42646bc0e1`
- Installed on the physical Android 14 phone using `adb install -r`.
- Build command: `./gradlew testDebugUnitTest assembleDebug --no-daemon`
- JavaScript checks and Gradle build/tests passed.

## Current verified status and remaining work

### Verified in this continuation
- Source compiles and unit tests pass.
- Updated APK installs over the existing app without wiping data.
- App launches on the physical phone; no fatal exception appeared in the inspected log window.
- Actual WhatsApp Web session is still linked and opens inside ClawLink.
- Actual group titles now render correctly in the chat list after the adapter title-resolution fix.
- Chat-list avatars are visible.
- Home-screen status bar blends with the active dark app background.
- Existing real conversation screenshot evidence shows the Android navigation area visually transparent over the conversation background.
- No outbound WhatsApp messages were sent.

### Partially verified / still open
- Status-bar blending and navigation transparency must still be regression-tested on every screen, theme, keyboard state, landscape, and both gesture and three-button navigation modes. Do not mark the full edge-to-edge phase complete yet.
- Channel filter is present in the UI and the adapter classifies `@newsletter`, but no live newsletter model was observed in the linked account. Actual channel population remains unverified.
- The custom-list UI currently stores lists in WebView localStorage. The current native `ReplyPolicy` supports `ALL`, `NEW`, `SELECTED`, and `MENTIONS`, but `SELECTED` currently denies all chats. The chosen custom list is not yet securely passed into the native send policy. This is a high-priority missing feature: add an explicit “AI may reply only to this list” selection and enforce the selected chat IDs in the native send layer. UI-only filtering is not sufficient.
- Assistant attachment UI/bridge and incoming media persistence have code paths, but end-to-end image/document upload, receive, open and persistence need device testing.
- Obsidian Sync and local archive UI/bridge exist. Test folder permission, live writes, 30-minute batching, restart recovery, deduplication, and safe API-key handling before claiming complete.
- Chat export exists; imported TXT messages need timestamp-aware parsing and a safe way to distinguish imported archive entries from live WhatsApp messages. Verify export/import on device.
- The app's actual self-chat is visible in the WhatsApp Web interface with a “(You)” label, but no chat ID was proven equal to the current account ID. Do not send test messages until exact self-chat identity is positively resolved.
- Older history remains limited to the latest 100 messages in the WhatsApp adapter. A previous `loadEarlierMsgs` probe stalled while the WebView was backgrounded. Do a controlled foreground test before implementing pagination.
- Delivery/read ticks, stickers, voice notes, reactions, channels, and all settings need end-to-end checks.

## Next actions

1. Implement native enforcement for custom AI reply filters. Persist the selected list's chat IDs outside localStorage and make `ReplyPolicy` check membership before any automated send. Preserve per-chat NEVER as the strongest override. Add unit tests for allowed/blocked chats and groups.
2. Add Channels to custom-list selection and confirm the native policy handles channel IDs safely. Do not enable automated replies to channels unless WhatsApp's supported send behaviour is confirmed.
3. Test assistant attachments and incoming media on-device using non-sensitive test content. Confirm stored files open through FileProvider and no base64 appears in the UI.
4. Complete archive and Obsidian integration tests, including retry/deduplication and 30-minute interval.
5. Complete timestamp-aware TXT import and chat export verification.
6. Re-test edge-to-edge/status/nav bars on every screen/theme/keyboard/orientation and record screenshots.
7. Continue WhatsApp history pagination investigation in the foreground.
8. Rebuild, install with `adb install -r`, inspect screenshots/logs, update this file and the Notion handoff. Do not commit or push without user instruction.

## Safety boundary

Do not send messages to arbitrary contacts, groups, or channels. Do not clear app data, unlink WhatsApp, or copy session cookies/credentials. Only use a self-chat for an outbound test after exact account identity matching is proven. Never log or publish phone numbers, full WhatsApp IDs, LIDs, tokens, cookies, or private message bodies.

## Browser-first web runtime started — 2026-12-18

- Implemented a separate Node.js web runtime under `web-server/` in the DeepSeek handoff working copy. It serves the existing ClawLink HTML/CSS assets directly; it does not replace the existing UI with a new mock-up.
- Added a real WhatsApp Web client using `whatsapp-web.js` + Puppeteer/Chrome, with persistent `LocalAuth` data isolated at `web-server/data/.wwebjs_auth`. This is a separate linked-device session from the existing Android app session; it does not copy, clear, or unlink the phone's session.
- Added local Express API + Socket.IO bridge for live connection state, QR delivery, chat list snapshots, message history retrieval, inbound/outbound message event updates, settings persistence (non-secret settings only), and chat preferences. Browser UI now loads through `/web-bootstrap.js`; static Demo mode is not used when the web runtime is active.
- Replaced the old static-preview entrypoint with the browser bootstrap and added an actual QR pairing panel to the WhatsApp connection page. UI only displays real WhatsApp chat data after the browser session has been paired; currently the unpaired empty state is visible, not fabricated sample conversations.
- Server launched at `http://127.0.0.1:4173` and opened in visible Chrome. Browser checks confirmed `window.ClawLink` and `window.ClawLinkWeb` are present, no Demo badge is rendered, connection status is `NOT LINKED`, a real QR data URL is received, QR panel is visible, and `/api/bootstrap` returns HTTP 200 with zero chats while unpaired.
- No WhatsApp account was paired yet, no outbound messages were sent, and no existing Android session was modified. The user must scan the displayed QR using WhatsApp → Linked devices to link this separate browser session.
- Important incomplete areas: browser AI generation/provider verification is not implemented yet; media upload/send, reactions, archive/Obsidian integrations, search, and full parity for all native-only controls remain unfinished. Scheduled-message CRUD is stored but automatic scheduled dispatch is not yet implemented in this web backend. Do not present these as complete. Raw provider API keys are deliberately not persisted by this backend; OS-keyring integration is still required.
- `node --check` passed for server and app JS. npm install succeeded but reported 17 dependency audit findings (5 moderate, 12 high); dependency review is required before production use. Local service is bound to loopback only, not exposed to LAN.
- Existing modified Android/Kotlin files and all earlier untracked files were preserved. No commit or push was created.

## Android-only direction restored — 2026-12-18 23:34 UTC

- User rejected the browser/web version and directed that ClawLink continue as an Android app only. Stopped the Node web runtime and deleted the generated `web-server/` directory. Removed only the web-bootstrap and QR-panel changes made for the web experiment from the shared Android HTML/JS assets; preserved all pre-existing Android UI and Kotlin work. No web session had been paired, and no Android WhatsApp data was touched.
- Android build was run with `./gradlew testDebugUnitTest assembleDebug --no-daemon`.
- Fixed an important native automation-policy ordering issue in `WhatsAppEngine.handleAutomation`: away replies, keyword-rule replies and welcome messages previously could run before the configured scope was checked. The native policy is now evaluated before any automated reply path, so OFF/NEW/MENTIONS/SELECTED and quiet-hours restrictions are applied consistently. Added a regression unit test.
- Test result: 8 unit tests, 0 failures, 0 errors. `git diff --check` passed.
- Built a new APK and installed it over the existing installation on the connected Motorola Moto G Stylus (2023), Android 14, using `adb install -r`. This preserves app data and the existing WhatsApp linked session. App process started; no fatal exception was found in the post-install log window. No WhatsApp messages were sent.
- Latest APK: `releases/ClawLink-Android-debug-latest.apk` (10,939,362 bytes). SHA-256: `7008b06b9772efcb631aef6a57d0814143d7b7030312eb9fdcad534c9eff5e7d`.
- Remaining user feature requirements (read-aloud, group monitoring while phone is off, unlimited in-app pinning, contact avatar overrides, human-like typing, sticker packs/creation, app lock, calls, Stories/Status, resource search, AI image analysis, bubble colours, live suggestions, Calendar, important-notice digests, Outreach and default Business Mode) are roadmap requirements, not all implemented. Continue Android-first, verify each capability on the device, and do not claim unsupported WhatsApp Web features such as calls/Stories as complete without a proven integration path.
- No commit or push created.

## Composer dock alignment and avatar fallback repair — 2026-12-19

- Reopened the actual OpenCode `Greeting` session from `~/.local/share/opencode/opencode.db` (session `ses_d7a4f6a0dffer8NeXW2c4gpIx9`) instead of relying only on the previous handoff summary. Reviewed the user's prior requests about the AI chat composer and attachments, WhatsApp-style chat UI, real profile pictures, responsive layout and uncluttered screen design.
- Found that Android already reuses the mobile bottom dock for the WhatsApp conversation composer and AI assistant composer, but their CSS bottom offsets differed: chat mode was lifted by an extra 38px while assistant mode sat at the normal dock baseline. Added a shared bottom-position rule so both composer modes use the same fixed bottom edge and keyboard/system-inset calculation.
- Repaired fallback avatar initials. The previous code split Unicode code points and could separate combining characters or mis-handle emoji-prefixed names. It now normalizes names, removes invisible direction/format marks, segments grapheme clusters, selects letter/number initials, and renders them in a non-wrapping centred text element. Applied to chat-list avatars and group-message sender avatars.
- Validation: Node syntax check passed; six grapheme/Unicode cases passed (Latin, combining accents, emoji-prefixed names, Arabic, numeric names and CJK); `git diff --check` passed; Gradle unit tests and debug APK build passed.
- Installed the updated APK over the existing Motorola Moto G Stylus (2023), Android 14 installation using `adb install -r`; existing app data and WhatsApp session were preserved. App process started; no fatal exception found in the inspected log window. No WhatsApp messages sent.
- Latest APK: `releases/ClawLink-Android-debug-latest.apk`. SHA-256: `c6571c8a1860868a6e2eea0f17351475aa2e3d76d7b86f61f881b8d02d33d876`.
- Open point to confirm with user: the shared composer position is aligned for WhatsApp conversations and the AI assistant. The other top-level tabs currently retain the navigation dock rather than showing a composer; clarify whether the same persistent composer should also appear on WhatsApp connection and Settings screens, and what context-specific action it should perform there.
- No commit or push created.
