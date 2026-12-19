# ClawLink WA   DeepSeek Engineering Handoff

Full working-copy handoff including current uncommitted source changes and Git history.

Original: /home/airgyl/Desktop/Workspace/Build Workspace/Collaborations/clawlink-wa
Handoff: /home/airgyl/Desktop/Workspace/Build Workspace/Collaborations/clawlink-wa-deepseek-handoff

## Operating rules
- Preserve current implementation; inspect before changing.
- Do not reset, clean, discard, or overwrite existing work.
- Do not clear app data or unlink the WhatsApp session.
- Never send messages to contacts during testing. Only use a conclusively verified self-chat.
- Never enter credentials into app text fields or expose tokens/session data/identifiers in logs.
- Do not claim verification without actual connected-device testing.
- Do not commit or push unless explicitly requested.
- Update Notion handoff: https://app.notion.com/43ab4cdafc4081588585d97958085e63

## Build
- Android project: android/
- Package: app.waweb.local
- Device: Motorola Moto G Stylus (2023), Android 14.
- Original SDK: /home/airgyl/Android/Sdk
- ADB: /home/airgyl/Android/Sdk/platform-tools/adb
- From android/: ./gradlew testDebugUnitTest assembleDebug --no-daemon
- Machine-specific android/local.properties and generated Gradle/build caches are excluded. Create local.properties with this machine's sdk.dir before building.

## Current state
- Android WebView wrapper around WhatsApp Web.
- Kotlin JS bridge sendMessage exposes required two-argument overload via @JvmOverloads. Bridge mismatch fixed; actual delivery remains unverified because a safe self-chat could not be resolved.
- Group IDs classify by @g.us; channels classify by @newsletter. Channel filter consumes isChannel/type. No live newsletter models observed; channel population unverified.
- Avatar retrieval uses batches of four and targets up to 250 chats. Helper returns raw base64. Device-side avatar display needs verification.
- Adapter still emits latest 100 messages. WhatsApp Web internal WAWebChatLoadMessages.loadEarlierMsgs({chat, msgCollection}) was found, but a controlled probe stalled with WebView backgrounded. Do not repeat blindly; do a controlled foreground test and implement safe merge/loading-state handling.
- Sticker picker/library and sticker-send bridge exist; end-to-end send/receive unverified.
- Voice recording path exists; end-to-end recording/delivery unverified.
- Incoming media persistence/rendering incomplete.
- Group/contact labels, avatar display, status-bar blending, navigation insets, three-dot menu actions, settings, and responsive UI need device verification/fixes.

## Changes included
Modified: app.css, app.js, index.html, wa_boot.js, AppBridge.kt, MainActivity.kt, WhatsAppEngine.kt, styles.xml.
Untracked sticker assets: android/app/src/main/assets/app/stickers/
Original working tree untouched. No credentials or WhatsApp session data included.

## First steps
1. Inspect git status --short and source before editing.
2. Read README.md and HOW_IT_WORKS.md.
3. Configure SDK path, run tests and assemble debug APK.
4. Continue from this working tree; do not revert existing changes.
