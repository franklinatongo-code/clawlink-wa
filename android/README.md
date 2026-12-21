# ClawLink WA 2.0

A focused Android app that keeps a WhatsApp Web session alive on your own phone and adds optional, carefully-scoped AI replies. Built as a clean rebuild of this repository after the original advertised feature set turned out not to match the code that was actually published.

> **Status:** app builds, unit tests pass, and the UI has been exercised at desktop and phone widths in a browser preview. It has **not** been installed on a phone or linked to a real WhatsApp account yet.

---

## What it does

- **One persistent WhatsApp session.** A single app-scoped WebView lives in the `Application`, owned by `WhatsAppEngine`, not by the Activity. Rotating the screen, switching apps, or reopening the UI attaches to the same session instead of recreating it.
- **Survives normal Android lifecycle churn.** Cookies and local storage are flushed whenever WhatsApp reaches a connected state; a foreground service (`SessionService`) holds the WebView and optional wake lock while background sync is on; `BootReceiver` restarts the service after reboot/app update; a `ConnectivityManager` callback triggers reconnect when the network returns; failed loads use bounded backoff before reloading `web.whatsapp.com`.
- **Real WhatsApp Web where it matters.** Media, documents, status, QR pairing and profile actions stay inside WhatsApp Web. The native UI does not fake those features.
- **Fast native chat UI.** A lightweight HTML/CSS/JS shell (no framework, fully offline assets) shows chats, message history, filters, search, per-chat controls, AI drafting, an AI assistant, and settings. Responsive layout: rail + two panes on wide screens, bottom navigation + drill-in conversation on phones. All phone-width interactive targets are ≥ 44 px.
- **Incoming message ring + sent tick.** Generated `message.wav` / `sent.wav` assets play through `SoundPlayer`, with optional vibration. Both can be previewed in Settings.
- **AI automation with hard guardrails.** `ReplyPolicy` is a pure Kotlin decision function used at send time — UI state cannot bypass it:
  - master switch must be on;
  - quiet hours must not be active (handles wrap-around ranges like 22:00–07:00);
  - per-chat `NEVER` always wins;
  - per-chat `ALWAYS` opts a chat in (still bounded by master switch and quiet hours);
  - otherwise the global direct/group scope applies:
    - **Direct:** Off · New people only (first message in a new chat) · Everyone · Only selected chats;
    - **Groups:** Off · Only when I’m mentioned · All group messages · Only selected chats.
- **Per-chat AI controls.** Every conversation has a three-state override (Default / Always / Never) and an optional extra instruction for that chat. The same controls are reachable from Settings → “Manage per-chat rules”.
- **AI drafting and assistant.** “Smart draft” and conversation summary are generated only on demand; the assistant tab works standalone. Any OpenAI-compatible chat-completions endpoint can be configured (URL, model, temperature, max tokens, context window, system prompt).
- **API key stays locked down.** The AI key is encrypted with an AES-GCM key in Android Keystore (`SecureKeyStore`), is never sent back to the WebView (the bridge returns only `hasApiKey`), and is excluded from settings patches sent by UI code.
- **Local-first data.** Chats, messages, assistant history and per-chat settings live in a local SQLite store (`ChatStore`). There is no analytics, no remote backend of our own, and `allowBackup=false`.

## What was intentionally removed / not added

- No media converters, habit trackers, or unrelated side tools.
- No fake WhatsApp capabilities that only work through the real WhatsApp Web client (no native status uploader, no offline media viewer, no contact sync outside the live client).
- No cloud sync, no external account, no telemetry.

## Project layout

```
android/app/src/main/
├── AndroidManifest.xml          permissions, launcher, service, boot receiver
├── assets/
│   ├── wa_boot.js               injected into WhatsApp Web: chat/message hooks, send bridge
│   └── app/                     native UI (index.html, app.css, app.js, message.wav, sent.wav)
├── java/app/waweb/local/
│   ├── ClawLinkApplication.kt   owns engine, stores, sounds for the process lifetime
│   ├── WhatsAppEngine.kt        persistent WebView, lifecycle, reconnect, ingest, AI send
│   ├── MainActivity.kt          hosts the native UI and switches to the live WebView
│   ├── AppBridge.kt             @JavascriptInterface API exposed to the UI
│   ├── AppSettings.kt           persisted settings model
│   ├── AppEvents.kt             native → UI event callbacks
│   ├── ChatStore.kt             SQLite chats/messages/assistant/per-chat overrides
│   ├── ReplyPolicy.kt           pure automation decision + quiet-hours logic
│   ├── Llm.kt                   OpenAI-compatible HTTP client
│   ├── SecureKeyStore.kt        Keystore AES-GCM storage for the AI key
│   ├── SessionService.kt        foreground service keeping the session alive
│   ├── SoundPlayer.kt           ring/sent tones + vibration
│   └── BootReceiver.kt          restart service after boot/update
└── res/                         theme, colors, adaptive launcher icons
```

## Build from source

Requirements: JDK 17, Android SDK (compileSdk 35). Point Gradle at your SDK, e.g. via `android/local.properties`:

```properties
sdk.dir=/path/to/Android/Sdk
```

Then from `android/`:

```bash
./gradlew :app:testDebugUnitTest :app:assembleDebug
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`

Current verified result: **7 unit tests pass, debug APK builds (~2.5 MB).** Tests cover `ReplyPolicy` decisions, quiet-hours wrap-around, scopes, per-chat overrides, and endpoint validation.

## Browser preview of the UI

The UI is plain static files, so it can be inspected without a device:

```bash
python3 -m http.server 4173 --bind 127.0.0.1 \
  --directory android/app/src/main/assets/app
```

Open `http://127.0.0.1:4173/index.html`. When `window.ClawLink` is absent, the app runs in **Demo** mode (badge next to “Messages”): it shows sample conversations, lets you exercise selection/sending/drafts/settings/assistant, and keeps preview settings in browser `localStorage`. It cannot connect to WhatsApp or make real AI calls — that only happens inside the Android app via the native bridge.

## First run on a phone (not done yet)

1. Install the debug APK on the phone.
2. Open ClawLink → WhatsApp tab → the live WhatsApp Web view appears in-app; scan the QR from WhatsApp → Linked devices.
3. Chat list and messages sync into the native tabs.
4. Settings → AI provider: paste an API key, choose endpoint/model, press **Test AI**.
5. Settings → Automation: enable auto-reply, choose direct/group scopes and quiet hours, tune per-chat overrides.
6. Grant notification permission when prompted so the foreground service notification and new-message alerts can appear.

Do not install, pair, or send from any account without the account owner’s explicit approval.

## Known limitations (honest)

- WhatsApp Web DOM internals (`wa_boot.js` hooks) are unofficial and can break whenever WhatsApp ships a major web change. The adapter is isolated in one injected file with guarded feature detection, but it is not guaranteed against upstream changes.
- Phone reliability (aggressive OEM battery killers, Doze) still varies. The app mitigates with a foreground service, optional wake lock and boot receiver, but cannot guarantee indefinite background uptime on every device.
- Phone-side visual checks and live pairing have **not** been performed yet; only browser-preview verification and JVM unit tests have been run.
- The app depends on WhatsApp Web’s own terms and behavior. Use it with your own account and at your own risk.
- Release builds are not minified/signed for distribution in this repo.

## License

MIT — see [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
