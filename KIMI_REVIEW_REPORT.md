# ClawLink WA — Post-limit review report

Date: 2026-12-19

## Correct project

Working repository: /home/airgyl/Desktop/Workspace/Build Workspace/Collaborations/clawlink-wa-deepseek-handoff

Do not use the older clawlink-wa repository. Saturday is the handoff and APK staging folder, not the source repository.

## Recovered post-limit instructions

The OpenCode continuation session and the latest project conversation were reviewed. The additional requirements were:

- Make the app responsive in portrait and landscape, with particular attention to landscape orientation.
- Inspect the actual WhatsApp app on the physical phone and use its real screens as the reference for missing ClawLink screens.
- Keep the existing linked WhatsApp session active during development. Do not clear app data, cookies, or relink as a troubleshooting shortcut.
- Fix confirmed broken behaviour. Do not present controls as functional when their implementation is missing.
- Strengthen session persistence for as long as the platform allows; do not promise an indefinite session because WhatsApp can invalidate linked devices remotely.
- Support sending, downloading, and opening/reading attachment types inside ClawLink. Do not send the user to WhatsApp Web or an external WhatsApp client for app features.

## Physical-phone inspection

- Inspected the installed WhatsApp Business app (package com.whatsapp.w4b), including the Chats, Calls, Updates, Tools, and Linked devices areas.
- The phone's visible UI was inspected without opening private conversations or sending messages.
- Kimi's 11:23 build was installed using `adb install -r`; Kimi reported app data was preserved, but a secure lockscreen blocked visual/interaction verification in that run.
- During this continuation, the WhatsApp Business app's Chats, Calls, Updates, Tools, and Linked devices areas were inspected without opening a private conversation or sending a message.
- A landscape rotation attempt later showed ChatGPT rather than ClawLink, so it was not a valid ClawLink landscape test. Rotation was restored to automatic.
- The latest assistant-attachments build was not installed during this continuation, to avoid interrupting the phone while it was in use.

## Changes made in the DeepSeek handoff repository

### Keep the WhatsApp runtime hidden

- Reworked the connection page to show ClawLink's own connection state and an in-app pairing QR panel.
- Added a QR-capture poll in wa_boot.js and a native onQr bridge. QR data is held in memory only and cleared when the connection succeeds; it is not written to logs or persistent storage.
- Changed the legacy openWhatsApp bridge path so it starts/keeps the hidden runtime and does not display the raw WhatsApp Web view.
- Removed the user-facing open-live path from the conversation empty state and header; the header now refreshes the conversation inside ClawLink.
- Changed the top menu to Connection. Capability cards no longer open an external client. Unsupported status/channel, blocking, and new-chat actions are not presented as working external handoffs; new-chat creation is disabled until native contact discovery exists.

QR extraction and pairing are code-complete only at the source level. The actual QR selector and scan flow still need physical-device verification.

### Attachments

- The WhatsApp chat file picker accepts any file type; common media and generic documents use the in-app media bridge. Ordinary audio files are sent as audio rather than voice notes.
- Added on-demand incoming media download and a Download action to Downloads/ClawLink using MediaStore on Android 10+. Inbound media is capped at 32 MB and outbound chat files at 16 MB.
- The AI assistant file picker now accepts all file types and handles images, audio transcription, text/SVG, PDF, DOCX, XLSX, PPTX, RTF, ODT, ODS, ODP, EPUB, ZIP text/document entries, and video previews. PDF files render up to the first six pages for vision models; video analysis uses only the first frame and does not transcribe its audio track.
- HEIC, BMP, TIFF, GIF, and oversized images are normalised to JPEG where Android can decode them. Unsupported formats produce an explicit error rather than being silently ignored.
- AI attachments are capped at 15 MB per file and 24 MB combined, with a maximum of 12 attachments and a 24 MB combined image-payload ceiling. Legacy binary Office formats and arbitrary binary files remain unsupported.

### Session persistence

- Confirmed the WebView is configured with cookies and DOM storage enabled, and the foreground SessionService/keep-alive path is present.
- Confirmed normal reconnect paths do not clear cookies or WebView storage. Clearing cookies and WebStorage remains confined to the explicit unlink/logout action.
- The installed app's saved hasSession flag was false, although lastConnectedAt and the WebView profile directories (including Cookies and IndexedDB) still existed. Cookie values were not read. This means the live linked state is not currently proven; it may have been remotely unpaired or the stored flag may be stale.
- No session data was cleared and no relink was attempted. WhatsApp can revoke or expire linked devices remotely, so 'forever' cannot be guaranteed by the app.

### Android lint repair

- Added the optional camera hardware feature declaration.
- Moved navigationBarDividerColor to values-v27 and retained all base theme items in that version-qualified style so the v27 theme does not accidentally lose the existing window, status-bar, or navigation-bar settings.

## Verification

- git diff --check: passed.
- node --check for app.js, wa_boot.js, and wa_utils.js: passed.
- tools/chat-import-test.js: passed.
- Gradle unit tests: 25 passed, 0 failures, 0 errors.
- lintDebug: passed.
- assembleDebug: passed.
- No Git reset, clean, commit, or push was performed.

Latest APK:

Saturday/apks/ClawLink-Android-debug-2026-12-19-assistant-attachments.apk

Size: 21,159,031 bytes

SHA-256: 921c4be7831b9fd0125e8b0b41b7945e5596b4cd9cf74204d3d3072669aeea38

The APK and its checksum are staged in Saturday/apks. The build has not been installed or end-to-end tested on the phone.

## Remaining work

1. Install the new APK with adb install -r only when the phone can be used for testing; verify the linked session is not cleared.
2. Verify that the in-app QR image is captured correctly, scan it only with the user's explicit approval, and confirm connection recovery without exposing the underlying WebView.
3. Test session retention across background/foreground, process death, network loss/recovery, reboot, and app update. Never clear data or cookies during these tests.
4. Test landscape and portrait on the actual device, including keyboard, system bars, chat list, conversation, settings, and attachment picker.
5. End-to-end test sending and receiving image, video, audio, sticker, PDF, and generic document files; test download, open, retry, and oversized-file errors.
6. Complete device verification of PDF rendering, Office extraction, image normalisation, video-frame preview, and audio transcription. Legacy .doc/.xls/.ppt and arbitrary binary formats remain unsupported; video audio is not transcribed.
7. Verify Channels/Status, older message history, Obsidian/archive recovery, and the remaining controls before marking them complete.
8. Review the long-held partial wake lock for battery impact while retaining a reliable background connection strategy.

Do not commit or push without the user's instruction.

## Earlier Kimi continuation reviewed

The existing `Saturday/roadmap/PROGRESS_2026-12-19.md` was read before continuing. It records substantial prior Kimi work that remains part of the current source:

- Chat display-name precedence and monotonic chat summaries fixed.
- Native AI reply allowlist for SELECTED scope persisted in SQLite; channel automation blocked; regression tests added.
- Timestamp-aware TXT import, strict local AI endpoint validation, image attachment payload handling, and Obsidian/archive sync fixes.
- Landscape/coarse-pointer CSS and JavaScript layout synchronisation, desktop/tablet chat dock, quick replies and wallpaper access, emoji picker and Settings navigation fixes, and asynchronous provider/Obsidian checks.
- Kimi reported 43/43 headless Chromium feature smoke checks and a 4-viewport layout audit with no horizontal overflow; 21 Gradle tests passed.
- Kimi installed the 11:23 build with `adb install -r`; app data was preserved, but secure-lockscreen restrictions blocked visual interaction testing in that run.

The 11:23 Kimi APK is preserved separately in Saturday/apks. The 14:10 build staged by this continuation includes the later hidden-WebView pairing and attachment changes. It has passed source/build checks but has not been installed on the phone.