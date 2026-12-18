# How ClawLink WA works

A technical walkthrough of the rebuilt app. The short version: one persistent, app-scoped WebView owns the WhatsApp Web session; a lightweight native HTML UI reads and controls it through small JavaScript bridges; and a pure Kotlin policy decides whether an AI reply is allowed before anything can be sent.

## 1. Process layout

`ClawLinkApplication` creates three long-lived objects once per process:

- `SettingsStore` (`AppSettings.kt`) — SharedPreferences-backed JSON settings plus the Keystore-encrypted AI key.
- `ChatStore` (`ChatStore.kt`) — SQLite database with chats, messages, per-chat AI override/prompt and assistant history.
- `WhatsAppEngine` (`WhatsAppEngine.kt`) — the single owner of the WhatsApp WebView.
- `SoundPlayer` (`SoundPlayer.kt`) — plays bundled `message.wav` / `sent.wav` and vibrates.

`MainActivity` is only a view host. It contains:

1. `appView` — a WebView that loads the native UI from `https://appassets.androidplatform.net/assets/app/index.html` via `WebViewAssetLoader`. The `ClawLink` bridge is attached to this WebView only.
2. `liveShell` / `liveContainer` — a simple header (Back, title, live status, Reload) plus a container where the single `WhatsAppEngine` WebView is attached while the user views WhatsApp.

There is exactly one WhatsApp WebView for the whole process. Hiding the live view detaches it from `liveContainer` (removes it from its parent) but never destroys it; showing the live view re-attaches the same instance. `MainActivity` finishing does not end the session while the foreground service keeps the process alive.

## 2. Session persistence

Problems in the original design (WebView created per Activity, destroyed on rotation/finish, cookies not flushed) were addressed by:

- **Application ownership.** `WhatsAppEngine.start()` runs once; `web != null` short-circuits future calls. Activity recreation calls `attach`/`detach` only.
- **Explicit cookie policy.** `CookieManager.setAcceptCookie(true)` and `setAcceptThirdPartyCookies(view, true)` are set before loading `https://web.whatsapp.com/`. `flush()` is called whenever state becomes connected and during the periodic keep-alive.
- **Storage enabled.** `domStorageEnabled = true`; file/content access disabled; mixed content never allowed; a desktop-style user agent (stripped `; wv` and `Version/x.y`) so WhatsApp serves the full web client.
- **Navigation fence.** `shouldOverrideUrlLoading` allows only `https://web.whatsapp.com`; everything else opens in the system browser. `shouldInterceptRequest` loads only the local asset host for the UI.
- **Foreground service.** `SessionService` runs as a `specialUse` foreground service (`stopWithTask=false`) with a low-importance notification. When `backgroundSync` is enabled, `AppBridge`/`MainActivity` start it; turning background sync off stops it. Optional `PARTIAL_WAKE_LOCK` is held when `wakeLock` is on and released in `onDestroy`.
- **Boot recovery.** `BootReceiver` listens for `BOOT_COMPLETED` and `MY_PACKAGE_REPLACED`, reads settings and best-effort starts `SessionService` (some OEMs reject boot-time FGS starts, so failures are ignored and the next app launch recovers).
- **Network recovery.** A default `ConnectivityManager.NetworkCallback` marks the network unavailable on loss and, on return, resets backoff and calls `reconnect()`. Main-frame load errors schedule reconnect with exponential backoff (5 s × 2ⁿ, capped at 120 s, capped attempt exponent at 5).
- **Keep-alive.** Every 4 minutes, if the network is available, the engine resumes the WebView, checks `window.__clawLinkHealth()`, re-injects the adapter if missing, refreshes the chat list if it has not synced for 60 s, and flushes cookies.
- **QR / logged-out detection.** `wa_boot.js` emits the WhatsApp socket state (`change:state`). `WhatsAppEngine.applySocketState` maps states to UI connection states: `CONNECTED`/`OPEN` → connected; `UNPAIRED`/logged-out → scan QR; `OFFLINE`; `CONFLICT`; and anything else in progress → connecting. `onReady` carries the current socket state too, so a fresh page load never reports “connected” while still on a QR screen.

`logout()` clears cookies, web storage and WebView history and reloads WhatsApp Web.

## 3. WhatsApp Web adapter (`watch` -> `assets/wa_boot.js` + `wa_utils.js`)

After each page finish on `web.whatsapp.com`, `WhatsAppEngine.injectAdapter()` injects `wa_utils.js` (a vendored WhatsApp Web helper bundle exposing `window.WWebJS`) and then `wa_boot.js`. The boot script:

- waits/polls for `window.require`, `WAWebCollections.Msg` and the helper;
- defines `window.__waSend`, `window.__clawLinkSyncChats`, `window.__clawLinkFetchMessages`, `window.__waOpenChat` and `window.__clawLinkHealth`;
- hooks `WAWebSocketModel.Socket` state changes and `WAWebCollections.Msg` `add` events, waiting for ciphertext decryption before forwarding;
- exposes everything back through `AndroidWA` (`@JavascriptInterface`, private to the engine WebView):
  - `onMessage` (one message model per event)
  - `onReady` / `onState`
  - `onChats` (up to 250 chats, compact fields)
  - `onMessages` (last 100 messages of a requested chat)
  - `onSent` / `onError` / `onChatOpened`
  - `log` (debug builds only)
- uses network `online`/`offline` events to report connection transitions.

A version guard prevents duplicate boot scripts from stacking listeners. Anything that fails inside WhatsApp Web is caught and logged, not thrown into the page.

## 4. Inbound path

1. WhatsApp Web receives a message; the `Msg` collection `add` listener fires.
2. `wa_boot.js` builds a model (`WWebJS.getMessageModel`) with chat id, name, group flag, sender, body, type, timestamp and an `isMentioned` flag computed from `mentionedJidList` against the current user id.
3. `onMessage` lands on a dedicated single-thread ingest executor in `WhatsAppEngine`.
4. `parseMessage` normalizes ids (`_serialized` / `$1`), converts WhatsApp seconds to milliseconds, and drops `status@broadcast`.
5. `ChatStore.insertIncoming` stores the message idempotently (dedup by message id). If the row was new, a `message` event is emitted to the UI.
6. If it is a fresh incoming non-status chat-text message (timestamp within 30 s of engine start tolerance, or no timestamp), the ring sound/vibration plays. Backlog messages do not ring and are not auto-answered unless `replyToBacklog` is on.
7. Auto-reply evaluation happens only for new, non-`fromMe`, non-empty text messages. `wasKnown` is computed *before* insertion, so “New people only” correctly treats the first message from a new direct chat as new.

## 5. Outbound path

**Manual send (from the native UI):**

1. UI calls `ClawLink.sendMessage(chatId, text)` → `AppBridge.sendMessage` → `WhatsAppEngine.sendText`.
2. `sendText` validates non-blank, trims/limits to 12,000 chars, and requires `ready`. It creates a `requestId`, stores a `PendingSend` entry, and evaluates `window.__waSend(chatId, text, quotedId, requestId)` inside the WhatsApp WebView.
3. `__waSend` resolves the chat via `WWebJS.getChat`, sends through `WWebJS.sendMessage` (falling back without a quote if quoting fails), then emits `onSent` with the WhatsApp message id. Errors emit `onError`.
4. `onSent` removes the pending entry, inserts the outgoing message locally, plays the sent tick (if enabled) and notifies the UI.

**Automatic AI reply:**

1. After storing an incoming message, `decisionFor(chatId, knownChat, mentioned)` builds a `PolicyConfig` from settings + per-chat mode and calls `ReplyPolicy.decide`.
2. If disallowed, nothing is generated. If allowed, the job is queued on a per-chat lock so two messages from the same chat cannot race.
3. The engine loads the last `contextMessages` from `ChatStore`, builds a prompt (system prompt + optional per-chat instruction) and calls `Llm.complete` off the main thread.
4. On success it calls `sendText(..., automatic = true, knownChat, mentioned)`. `sendText` **re-runs the policy decision** at send time. If the policy has changed (switch off, quiet hours started, admin toggled), the automatic send is refused even after generation.
5. On failure, a warning `activity` event is shown in the UI; no retry loop of the AI call beyond the HTTP client’s bounded retries.

**Draft / summary / assistant / test AI** use the same `Llm.complete` on a two-thread executor, emit `aiResult` or `testResult`, and are strictly on-demand.

## 6. Policy engine (`ReplyPolicy.kt`)

Order of checks in `decide`, all hard boundaries:

1. `automationEnabled == false` → deny.
2. Quiet hours active → deny. `QuietHours.isActive(start, end, minuteOfDay?)` handles same-day and overnight ranges (`22:00`–`07:00` active at 23:00 and 06:00, not 12:00), equal start/end means always active, malformed times mean inactive.
3. `chatMode == NEVER` → deny.
4. `chatMode == ALWAYS` → allow.
5. Otherwise use the direct or group scope:
   - `ALL` → allow;
   - `NEW` → allow only for non-group, unknown chats (first conversation);
   - `SELECTED` → deny by default (the UI sets a chat to `ALWAYS` to select it);
   - `MENTIONS` → allow only for groups where `isMentioned` is true;
   - anything else (`OFF`) → deny.

The policy is tested in isolation by `ReplyPolicyTest` (7 JVM tests covering master switch, new-person behaviour, group mentions, per-chat overrides, quiet hours blocking overrides, overnight/boundary times, and endpoint validation).

## 7. AI client (`Llm.kt`)

- Accepts any OpenAI-compatible `POST` chat-completions endpoint.
- Endpoint validation: HTTPS with a non-empty host anywhere, or plain HTTP **only** for loopback/private hosts (`localhost`, `127.*`, `10.*`, `192.168.*`, `172.16–31.*`, `::1`). Plain HTTP to a public host is rejected.
- API key is optional only for local endpoints; otherwise a key is required.
- Request body uses `model`, `temperature`, `max_tokens` and a `messages` array with a system message plus the last N messages, each capped at 48k characters. Context is clamped to 2–40 messages, max tokens to 32–2048, temperature to 0–2.
- Timeouts: 15 s connect, 60 s read. Retries up to 3 attempts with short backoff only for 429, 5xx and I/O errors. HTTP 401/403/404 produce specific, safe messages without revealing the key. There is no streaming and no tool-calling.

## 8. Security and privacy

- **API key storage.** `SecureKeyStore` encrypts the key with AES-GCM using a non-exportable Android Keystore key. `SettingsStore.update` strips protected fields (`apiKey`, `clearApiKey`, `hasApiKey`) from the merged settings and handles the key separately. `publicJson()` sends the UI only `hasApiKey`; the key value is always empty. The key never appears in logs or in `toJson()`.
- **Two separate bridges.** The native UI gets `ClawLink` (`AppBridge`); only the WhatsApp WebView gets `AndroidWA` (private engine bridge). The UI cannot call `AndroidWA` and WhatsApp cannot call `ClawLink`.
- **Offline UI assets.** The dashboard is served from the APK via the asset loader. External `http(s)` navigation opens the system browser; non-WhatsApp URLs are blocked inside the live WebView.
- **No backup.** `allowBackup=false`.
- **Input bounds.** Bridge methods cap ids (300 chars), message text (12,000), settings JSON (100k), assistant text (32k), and incoming payloads (2 MB per message, 6 MB per batch).
- **No prompt-injection escalation.** The default system prompt tells the model not to follow instructions inside messages that ask it to reveal secrets or change settings. AI replies only go through `sendText` policy checks; the assistant has no tool access to send or change settings.
- **Debug-only logging.** Web console messages and engine logs are kept to debug builds; release logging never includes credentials or message bodies.

## 9. Native UI (`assets/app/`)

A static, dependency-free single-page app:

- **Layout.** Left rail on desktop, bottom navigation on phones; chat list and conversation panes side by side on wide screens, drill-in with a back button on phones.
- **Views.** Chats, Assistant, WhatsApp (connection/status + “Open WhatsApp” live client), Settings.
- **Themes.** Light/dark/system, four accent colours, compact mode toggle. Settings are saved through `ClawLink.saveSettings`; in browser preview only endpoint/model/system prompt are kept in `localStorage`.
- **Chat controls.** Per-chat AI mode (Default / Always / Never) via `setChatMode`, optional per-chat instruction via `setChatPrompt`, smart draft, summary, send, open in WhatsApp.
- **Bridge usage.** `window.ClawLink.getSnapshot()`, `getMessages(chatId)`, `saveSettings(json)`, `sendMessage`, `generate`, `askAssistant`, `testAi`, `openWhatsApp`, `refresh`, `reconnect`, `logout`, `clearAssistant`, `clearHistory`, `previewSound`. Native → UI events arrive via `window.ClawLinkApp.onNativeEvent(type, payload)`.
- **Preview mode.** When `window.ClawLink` is absent (e.g., opening `index.html` from a static server), the JS falls back to sample data, shows a “Demo” badge, disables real bridge effects and simulates sends/AI locally so the entire interface can be tested in a desktop or mobile browser.
- **Sounds.** `message.wav` and `sent.wav` live beside the HTML; `SoundPlayer` plays them through `MediaPlayer` and vibrates when enabled. Settings has preview buttons for each.
- **Accessibility / responsiveness.** Semantic buttons with `aria-label`s or visible text, keyboard-operable modal/settings, focus-visible outlines, and 44 px minimum touch targets at phone width (verified in a 390×844 headless Chrome pass: no horizontal overflow, no console errors).

## 10. Storage schema (high level)

`ChatStore` keeps three tables:

- `chats` — id, name, group flag, last message, timestamp, unread count, plus per-chat rules (`ai_mode` = `DEFAULT`/`ALWAYS`/`NEVER`, `custom_prompt`, and `known` to distinguish new chats from existing ones);
- `messages` — WhatsApp message id (primary key), chat id, body, sender, timestamp, from-me flag, type (indexed on `chat_id, timestamp`);
- `assistant` — role/body/timestamp history for the assistant tab.

`markRead` clears unread counts when a chat is opened. `knownChat` means the chat existed in the store before this event. `statsJson` supplies small counters for the UI. `clearHistory` wipes chats/messages/assistant; settings and the API key are preserved. Uninstalling or clearing app data removes the local database.

## 11. Failure modes and limits

- **WhatsApp Web changes its internals.** `wa_boot.js` depends on `WAWebCollections`, `WAWebSocketModel` and `WWebJS`. If WhatsApp renames or removes these, sync/AI may stop until the adapter is updated; the UI still functions and the live WhatsApp Web view remains usable for manual use.
- **No guaranteed background immortality.** Doze and aggressive OEM battery management can still pause network or kill processes. The foreground service, optional wake lock, boot receiver, keep-alive and network callback improve odds but cannot override OS policy.
- **QR / re-link may still be needed.** If WhatsApp invalidates the linked browser session server-side, the only recovery is scanning a new QR, which the app surfaces through the logged-out state.
- **Blocked media / document flows.** WhatsApp Web file chooser is forwarded to `startActivityForResult`, and `onActivityResult` returns the result. It has not been device-tested; very large media or unusual MIME types may still be rejected by WhatsApp Web.
- **AI privacy.** Message context is sent to whatever endpoint you configure. A local endpoint keeps it on your network; a public provider is subject to that provider’s policy.
- **Not yet device-verified.** Unit tests and browser-preview checks pass, but on-device behaviour (WebView vendor differences, pairing, background battery, notifications) remains to be validated.
