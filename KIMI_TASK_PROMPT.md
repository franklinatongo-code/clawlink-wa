# Kimi task — ClawLink Saturday review and continuation

You are continuing the existing ClawLink WA Android project. The correct working repository is:

/home/airgyl/Desktop/Workspace/Build Workspace/Collaborations/clawlink-wa-deepseek-handoff

Do NOT work in the older clawlink-wa repository. The folder /home/airgyl/Desktop/Workspace/Build Workspace/Collaborations/Saturday is a handoff/evidence folder; it contains APK copies and the current roadmap/handoff documents.

## Read first
1. Saturday/roadmap/DEEPSEEK_MASTER_PROMPT_AND_ROADMAP.md
2. Saturday/roadmap/DEEPSEEK_HANDOFF.md
3. Saturday/roadmap/DEEPSEEK_PROGRESS_2026-12-18.md

Treat the master roadmap and latest progress notes as authoritative. Preserve all existing repository changes and continue from the current DeepSeek handoff state. Do not reset, clean, overwrite, or discard work.

## First actions
- Confirm the exact repository path above.
- Inspect git status --short, recent commits, source tree, existing tests, and APK hashes.
- Compare the APKs in Saturday/apks/ with the corresponding files in the repository releases/ directory.
- Confirm which APK is the latest build before installing or testing anything.
- Check whether the physical Android device is connected before device testing. Use adb install -r only; do not uninstall, clear app data, clear WebView storage, or unlink WhatsApp.

## Work
Follow the roadmap phase by phase. Prioritise correctness and actual Android-device behaviour over code-only claims. Continue unresolved work from the progress report, including native enforcement of selected AI reply scopes, assistant attachments/media, channels, archive/Obsidian behaviour, timestamp-aware import/export, system-bar regression testing, history pagination, and remaining user-requested features. Verify each feature against the real runtime before marking it complete.

Preserve the existing ClawLink visual design. Make focused changes, add regression tests, and run the documented JavaScript, Gradle, lint, and build checks where applicable. Do not invent WhatsApp APIs or fabricate chat data.

## Safety and privacy
- Never send messages, media, reactions, calls, status updates, or group/channel posts to arbitrary people.
- Do not send any outbound test message unless the exact self-chat identity is positively proven and the user has explicitly authorised the test.
- Never expose phone numbers, full WhatsApp IDs, LIDs, cookies, tokens, API keys, credentials, or private message contents in logs, screenshots, reports, or Git.
- Never copy WhatsApp session data or credentials into the Saturday folder.
- Do not claim device verification based only on compilation or a browser preview.
- Do not commit or push unless explicitly requested.

## Deliverables
- Keep source changes in the correct DeepSeek handoff repository.
- Write a dated, evidence-based review and continuation report to Saturday/KIMI_REVIEW_REPORT.md.
- If a new APK is built, copy it and its SHA-256 file into Saturday/apks/ with an unambiguous date/build filename. Do not overwrite existing baseline APKs.
- Update the progress notes in Saturday/roadmap/ with verified changes and remaining work.
- Finish with a concise summary of files changed, tests run, device checks, APK path/hash, and anything blocked or unverified.


## Additional user follow-up requirements — 2026-12-19

- Make the app highly responsive in portrait and landscape, especially when the phone is rotated to landscape.
- Use the actual WhatsApp app on the phone as a reference for missing screens. Do not inspect private conversation contents or send test messages.
- Preserve the linked WhatsApp session. Never clear app data, cookies, WebStorage, or linked-device state as a troubleshooting shortcut. Do not promise that a WhatsApp session can last forever.
- Fix broken features; do not leave visible controls that pretend to work. If a feature cannot be implemented reliably, mark it unavailable in ClawLink rather than redirecting the user elsewhere.
- Attachments must be sendable, downloadable, and openable/readable inside ClawLink. Nothing in the UI should navigate to or display the raw WhatsApp Web client. The WhatsApp runtime may remain hidden in the persistent WebView for sync and pairing.

## Latest continuation state

- The latest source build is staged at `Saturday/apks/ClawLink-Android-debug-2026-12-19-post-limit.apk`.
- SHA-256: `460ee0ab198682ed8b39518c91c59c8db84af85938525fe07ab2bb1227e164c1`.
- Source checks passed: JS syntax, `git diff --check`, chat-import test, 21 Gradle unit tests, lint, and debug build.
- The build has not yet been installed or end-to-end tested on the physical phone.
- The installed app reported `hasSession=false` even though its WebView Cookies/IndexedDB profile directories existed and `lastConnectedAt` was present. Do not assume the linked session is active. Do not clear anything. Investigate the state safely.
- An in-app QR capture/connection panel, hidden-WebView pairing bridge, on-demand inbound media download, and Downloads/ClawLink save action have been added. These require physical-device verification before being marked complete.
- Inbound media is capped at 32 MB and outbound chat file sending at 16 MB. AI-assistant PDF/Office/ZIP/video attachment handling was added in the later assistant-attachments build; see the newest build section for supported formats and limits.
- WhatsApp Business UI areas inspected on the phone: Chats, Calls, Updates, Tools, and Linked devices. No private chat was opened and no message was sent.
- Landscape device verification, QR scan, session-recovery tests, and media send/download/open end-to-end tests remain outstanding.

Read `KIMI_REVIEW_REPORT.md` and the appended section in `roadmap/DEEPSEEK_PROGRESS_2026-12-18.md` before continuing. Preserve all existing source changes and do not commit or push.

## Superseding build — 2026-12-19 14:10

Read `roadmap/PROGRESS_2026-12-19.md` as well as the DeepSeek progress file; it contains three Kimi continuation stages, including the responsive landscape and 43/43 headless smoke work.

Newest source build:
`apks/ClawLink-Android-debug-2026-12-19-1410-post-limit.apk`
SHA-256: `fcbd7a3a7602cf74134548c3e03b9b0da1b61442df63648aae2e2874b15c644c1`
Size: 21,143,648 bytes.

This supersedes the earlier 11:23 Kimi APK. The new 14:10 build has passed JS checks, chat-import test, 21 unit tests, lint, and assembleDebug, but has not been installed on the phone. Do not install or disrupt the phone while it is in use. Validate QR pairing and attachment flows only when device interaction is available.

## Newest build — assistant attachment expansion

Newest APK: `apks/ClawLink-Android-debug-2026-12-19-assistant-attachments.apk`
SHA-256: `921c4be7831b9fd0125e8b0b41b7945e5596b4cd9cf74204d3d3072669aeea38`
Size: 21,159,031 bytes.

AI assistant file input now accepts all file types and supports images, audio transcription, text/SVG, PDF (first six pages rendered), DOCX/XLSX/PPTX/RTF/ODT/ODS/ODP/EPUB extraction, ZIP text/Office entries, and video first-frame preview. Unsupported formats are reported explicitly. Limits are 15 MB per file and 24 MB combined; video audio is not transcribed and legacy binary Office formats remain unsupported.

Validation: 25 Gradle unit tests passed with 0 failures/errors; JS syntax, chat-import test, git diff check, lintDebug, and assembleDebug passed. This newest APK has not been installed on the phone; perform device verification only when safe and without clearing app data or cookies.