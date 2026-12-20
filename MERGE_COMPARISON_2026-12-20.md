# ClawLink merge comparison — 2026-12-20

## Comparison result

Saturday is an APK staging and handoff folder, not a second source checkout. It contains dated APKs, checksum files, Kimi review notes, and the roadmap. The authoritative source remains:

`/home/airgyl/Desktop/Workspace/Build Workspace/Collaborations/clawlink-wa-deepseek-handoff`

The newest Saturday baseline before this merge was the AI attachment build:
- APK: `apks/ClawLink-Android-debug-2026-12-19-assistant-attachments.apk`
- SHA-256: `921c4be7831b9fd0125e8b0b41b7945e5596b4cd9cf74204d3d3072669aeea38`

The current source checkout already contains the feature work represented by that baseline, including:
- Kimi's chat-name and monotonic chat-summary fixes.
- Selected-chat AI reply allowlist and channel automation guard.
- Timestamp-aware TXT import and strict local AI endpoint validation.
- Obsidian/archive sync repairs.
- Landscape/coarse-pointer responsive UI and layout synchronisation.
- Assistant image, audio, PDF, Office/OpenDocument, EPUB, ZIP and video-preview attachment support.
- WhatsApp media download/save support and hidden-WebView pairing UI.

The current source additionally contains the phone-number pairing reliability changes:
- Better WhatsApp phone field and button detection.
- Native value setter and input/change events for controlled fields.
- Delayed and retryable Next/Continue handling.
- WhatsApp network-error detection and clearer pairing states.
- WebView navigation/load and HTTP error tracking with reconnect handling.

## Merge action

No second source tree was available in Saturday, so there was no source-code cherry-pick or directory overwrite. The combined build was produced from the authoritative source checkout and staged into Saturday.

New combined APK:
- `apks/ClawLink-Android-debug-2026-12-20-phone-pairing-fixes.apk`
- SHA-256: `d8d4eadf46156a994293bce593662e9e5f2ac604c6751c2a20ae5377ade9071a`
- Size: 21,161,582 bytes

Updated convenience copies:
- `apks/ClawLink-Android-debug-latest.apk`
- `apks/ClawLink-Android-debug.apk`
- Source repository `releases/ClawLink-Android-debug-latest.apk` and `ClawLink-Android-debug.apk`

All four latest APK copies have matching SHA-256:
`d8d4eadf46156a994293bce593662e9e5f2ac604c6751c2a20ae5377ade9071a`.

Older dated Saturday builds were preserved unchanged.

## Verification

- JavaScript syntax check: passed.
- `git diff --check`: passed.
- `./gradlew testDebugUnitTest assembleDebug`: BUILD SUCCESSFUL.
- Installed on the connected Android device using `adb install -r`, preserving app data.
- Launched successfully; `ClawLink adapter ready` observed in logcat.
- Live phone-number pairing has not yet been completed with the user's number and confirmation on their primary WhatsApp phone.

No Git reset, clean, commit, or push was performed. WhatsApp app data, cookies, IndexedDB and session state were not cleared.
