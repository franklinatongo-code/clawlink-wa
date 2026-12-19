package app.waweb.local

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/** App-scoped WhatsApp client. Activities attach to it; they never own or destroy its session. */
class WhatsAppEngine(private val app: ClawLinkApplication) {
    private val main = Handler(Looper.getMainLooper())
    private val ingest = Executors.newSingleThreadExecutor()
    private val replies = Executors.newFixedThreadPool(4)
    private val aiTasks = Executors.newFixedThreadPool(2)
    private val pending = ConcurrentHashMap<String, PendingSend>()
    private val chatLocks = ConcurrentHashMap<String, Any>()
    private val lastAwayAt = ConcurrentHashMap<String, Long>()
    private val prefs = app.getSharedPreferences("clawlink_session", Context.MODE_PRIVATE)
    private val startedAtSec = System.currentTimeMillis() / 1000
    private var web: WebView? = null
    private var hostActivity: Activity? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var reconnectAttempts = 0
    private var lastSyncAt = 0L
    private var lastChatRequestAt = 0L
    private var schedulerStarted = false

    @Volatile private var ready = false
    @Volatile private var networkAvailable = true
    @Volatile private var liveRequested = false
    @Volatile private var hasStoredSession = prefs.getBoolean("hasSession", prefs.getLong("lastConnectedAt", 0L) > 0L)
    @Volatile private var connection = if (hasStoredSession) "STARTING" else "NOT_LINKED"
    @Volatile private var detail = if (hasStoredSession) "Preparing secure WhatsApp session" else "No WhatsApp account linked yet"

    private data class PendingSend(
        val chatId: String,
        val text: String,
        val automatic: Boolean,
        val quotedId: String?,
        val quotedSender: String,
        val quotedBody: String,
        val scheduledId: Long? = null,
        val type: String = "chat",
    )

    private data class IncomingMessage(
        val id: String,
        val chatId: String,
        val chatName: String,
        val body: String,
        val sender: String,
        val senderId: String,
        val type: String,
        val timestamp: Long,
        val fromMe: Boolean,
        val isGroup: Boolean,
        val isMentioned: Boolean,
        val quotedId: String,
        val quotedBody: String,
        val quotedSender: String,
        val media: JSONObject?,
        val raw: JSONObject,
    )

    @SuppressLint("SetJavaScriptEnabled")
    fun start() {
        if (Looper.myLooper() != Looper.getMainLooper()) {
            main.post { start() }
            return
        }
        if (web != null) return
        val view = WebView(app)
        web = view
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(view, true)
        }
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            useWideViewPort = true
            loadWithOverviewMode = true
            mediaPlaybackRequiresUserGesture = false
            builtInZoomControls = true
            displayZoomControls = false
            userAgentString = desktopUserAgent(userAgentString)
        }
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        view.addJavascriptInterface(WhatsAppBridge(), "AndroidWA")
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                return !isWhatsAppUrl(request?.url?.toString())
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (isWhatsAppUrl(url)) injectAdapter()
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?,
            ) {
                if (request?.isForMainFrame == true) {
                    updateState("OFFLINE", "WhatsApp page failed to load; reconnecting")
                    scheduleReconnect()
                }
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(message: ConsoleMessage?): Boolean = BuildConfig.DEBUG

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?,
            ): Boolean {
                val activity = hostActivity ?: return false
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return try {
                    activity.startActivityForResult(params!!.createIntent(), FILE_REQUEST)
                    true
                } catch (_: Exception) {
                    fileCallback?.onReceiveValue(null)
                    fileCallback = null
                    false
                }
            }
        }
        view.onResume()
        registerNetworkCallback()
        scheduleScheduler()
        if (hasStoredSession) {
            if (networkAvailable) beginLoad("Restoring your WhatsApp session")
            else updateState("OFFLINE", "Waiting for a network connection")
        } else {
            updateState("NOT_LINKED", "No WhatsApp account linked yet")
        }
    }

    /** Explicit user action: open the live WhatsApp Web client for pairing or manual use. */
    fun requestLive() {
        main.post {
            start()
            if (!liveRequested) {
                if (!networkAvailable) {
                    updateState("OFFLINE", "Waiting for a network connection")
                } else {
                    beginLoad(if (hasStoredSession) "Restoring your WhatsApp session" else "Opening WhatsApp Web")
                }
            } else {
                web?.onResume()
            }
        }
    }

    private fun beginLoad(stateDetail: String) {
        val view = web ?: return
        liveRequested = true
        updateState("CONNECTING", stateDetail)
        view.loadUrl(WHATSAPP_URL)
        scheduleKeepAlive()
    }

    /** WhatsApp Web serves a "use a computer" page to Android/mobile user agents. */
    private fun desktopUserAgent(current: String): String {
        val chrome = Regex("Chrome/([0-9]+(?:\\.[0-9]+)*)").find(current)?.groupValues?.get(1)
            ?: "131.0.0.0"
        return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/$chrome Safari/537.36"
    }

    private fun isWhatsAppUrl(raw: String?): Boolean {
        val uri = raw?.let { runCatching { Uri.parse(it) }.getOrNull() } ?: return false
        return uri.scheme == "https" && uri.host == "web.whatsapp.com"
    }

    fun attach(container: ViewGroup, activity: Activity) {
        requestLive()
        hostActivity = activity
        main.post {
            val view = web ?: return@post
            (view.parent as? ViewGroup)?.removeView(view)
            container.removeAllViews()
            container.addView(
                view,
                ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
            )
            view.onResume()
        }
    }

    fun detach() {
        // Keep the WhatsApp WebView attached to its invisible host while ClawLink is
        // showing its own UI. Detaching it suspends WebView timers/socket activity,
        // which made sends appear to work only after opening the live WhatsApp screen.
        main.post { web?.onResume() }
    }

    fun handleFileChooser(resultCode: Int, data: Intent?) {
        val callback = fileCallback ?: return
        fileCallback = null
        callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
    }

    private fun asset(name: String): String =
        app.assets.open(name).bufferedReader().use { it.readText() }

    private fun injectAdapter() {
        val view = web ?: return
        val utils = asset("wa_utils.js")
        val boot = asset("wa_boot.js")
        view.evaluateJavascript(utils) {
            view.evaluateJavascript(boot, null)
        }
    }

    private fun evaluate(script: String) {
        if (Looper.myLooper() != Looper.getMainLooper()) {
            main.post { evaluate(script) }
            return
        }
        val view = web ?: run {
            start()
            return
        }
        runCatching { view.evaluateJavascript(script, null) }
            .onFailure { updateState("OFFLINE", "WhatsApp is temporarily unavailable") }
    }

    private fun registerNetworkCallback() {
        if (networkCallback != null) return
        val manager = app.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        networkAvailable = manager.activeNetwork != null
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                networkAvailable = true
                reconnectAttempts = 0
                if (!liveRequested && !hasStoredSession) return
                updateState("CONNECTING", "Network restored; reconnecting WhatsApp")
                main.post { reconnect() }
            }

            override fun onLost(network: Network) {
                networkAvailable = manager.activeNetwork != null
                if (!networkAvailable) updateState("OFFLINE", "No network connection")
            }
        }
        networkCallback = callback
        runCatching { manager.registerDefaultNetworkCallback(callback) }
    }

    private fun scheduleReconnect() {
        if (!networkAvailable) return
        main.removeCallbacks(reconnectTask)
        val delay = (5_000L * (1L shl reconnectAttempts.coerceAtMost(5))).coerceAtMost(120_000L)
        reconnectAttempts = (reconnectAttempts + 1).coerceAtMost(6)
        main.postDelayed(reconnectTask, delay)
    }

    private val reconnectTask = Runnable { reconnect() }

    fun reconnect() {
        main.post {
            if (!networkAvailable) {
                updateState(if (hasStoredSession) "OFFLINE" else "NOT_LINKED", "Waiting for a network connection")
                return@post
            }
            start()
            if (!liveRequested) {
                if (!hasStoredSession) {
                    updateState("NOT_LINKED", "No WhatsApp account linked yet")
                    return@post
                }
                beginLoad("Restoring your WhatsApp session")
                return@post
            }
            web?.onResume()
            updateState("CONNECTING", if (hasStoredSession) "Restoring your WhatsApp session" else "Reconnecting to WhatsApp Web")
            if (ready) {
                evaluate("window.__clawLinkHealth && window.__clawLinkHealth()")
                requestChats()
            } else {
                web?.loadUrl(WHATSAPP_URL)
            }
        }
    }

    private fun scheduleKeepAlive() {
        main.removeCallbacks(keepAliveTask)
        main.postDelayed(keepAliveTask, KEEP_ALIVE_MS)
    }

    private val keepAliveTask = object : Runnable {
        override fun run() {
            val view = web
            if (view != null && liveRequested && networkAvailable) {
                view.onResume()
                if (ready) {
                    view.evaluateJavascript("window.__clawLinkHealth ? JSON.stringify(window.__clawLinkHealth()) : null") { health ->
                        if (health == null || health == "null") {
                            ready = false
                            injectAdapter()
                        } else if (System.currentTimeMillis() - lastSyncAt > 60_000) {
                            requestChats()
                        }
                    }
                } else {
                    injectAdapter()
                }
                CookieManager.getInstance().flush()
            }
            scheduleKeepAlive()
        }
    }

    private fun scheduleScheduler() {
        if (Looper.myLooper() != Looper.getMainLooper()) {
            main.post { scheduleScheduler() }
            return
        }
        if (schedulerStarted) return
        schedulerStarted = true
        app.store.recoverInterruptedScheduled()
        main.postDelayed(schedulerTask, 8_000L)
    }

    private val schedulerTask = object : Runnable {
        override fun run() {
            runScheduled()
            main.postDelayed(this, 20_000L)
        }
    }

    private fun runScheduled() {
        if (!ready || !networkAvailable) return
        val due = runCatching { app.store.dueScheduled(System.currentTimeMillis()) }.getOrDefault(emptyList())
        if (due.isEmpty()) return
        var changed = false
        for (item in due) {
            // Claim the row before dispatch so the 20-second scheduler cannot enqueue duplicates.
            app.store.markScheduled(item.id, "sending")
            val requestId = sendText(item.chatId, item.body, automatic = false, scheduledId = item.id)
            if (requestId == null) {
                app.store.markScheduled(item.id, "pending")
            } else {
                changed = true
            }
        }
        if (changed) AppEvents.emit("scheduled", JSONObject())
    }

    fun requestChats(force: Boolean = false) {
        if (!ready) return
        val now = System.currentTimeMillis()
        // onReady and socket-state callbacks may both report CONNECTED in quick
        // succession. Avoid repeatedly syncing and repainting the chat list.
        if (!force && now - lastChatRequestAt < CHAT_SYNC_MIN_INTERVAL_MS) return
        lastChatRequestAt = now
        lastSyncAt = now
        evaluate("window.__clawLinkSyncChats && window.__clawLinkSyncChats(${JSONObject.quote(UUID.randomUUID().toString())})")
    }

    fun requestMessages(chatId: String) {
        if (!ready || chatId.isBlank()) return
        evaluate(
            "window.__clawLinkFetchMessages && window.__clawLinkFetchMessages(" +
                "${JSONObject.quote(chatId)}, ${JSONObject.quote(UUID.randomUUID().toString())})",
        )
    }

    fun markChatSeen(chatId: String) {
        if (!ready || chatId.isBlank() || chatId.length > 300) return
        evaluate("window.__waSeen && window.__waSeen(${JSONObject.quote(chatId)})")
    }

    fun openChat(chatId: String) {
        if (chatId.isNotBlank()) evaluate("window.__waOpenChat && window.__waOpenChat(${JSONObject.quote(chatId)})")
    }

    fun sendText(
        chatId: String,
        text: String,
        quotedId: String? = null,
        automatic: Boolean = false,
        knownChat: Boolean = true,
        mentioned: Boolean = false,
        scheduledId: Long? = null,
    ): String? {
        val clean = text.trim().take(12_000)
        if (chatId.isBlank() || clean.isBlank() || !ready) {
            if (automatic.not()) AppEvents.emit("sendError", JSONObject().put("error", "WhatsApp is still connecting. Try again when it is linked."))
            return null
        }
        if (automatic) {
            val decision = decisionFor(chatId, knownChat, mentioned)
            if (!decision.allowed) return null
        }
        val quote = quotedId?.let { app.store.messageQuote(it) }
        val requestId = UUID.randomUUID().toString()
        pending[requestId] = PendingSend(
            chatId, clean, automatic, quotedId, quote?.first.orEmpty(), quote?.second.orEmpty(), scheduledId,
        )
        val script = "(function(){ if (typeof window.__waSend === 'function') { window.__waSend(${JSONObject.quote(chatId)}, " +
            "${JSONObject.quote(clean)}, ${quotedId?.let(JSONObject::quote) ?: "null"}, ${JSONObject.quote(requestId)}); } else { " +
            "AndroidWA.onError(JSON.stringify({requestId:${JSONObject.quote(requestId)},chatId:${JSONObject.quote(chatId)},error:'WhatsApp send adapter is not installed. Reconnect WhatsApp and retry.'})); } })();"
        evaluate(script)
        // Never leave an optimistic bubble pending forever if the WebView adapter
        // fails to call back (for example, after a WhatsApp Web reload).
        main.postDelayed({
            if (pending.remove(requestId) != null) {
                AppEvents.emit("sendError", JSONObject()
                    .put("requestId", requestId)
                    .put("chatId", chatId)
                    .put("error", "WhatsApp did not confirm the message. Check the connection and try again."))
            }
        }, 30_000L)
        return requestId
    }

    fun sendMedia(chatId: String, data: String, mime: String, filename: String, caption: String, asVoice: Boolean, asSticker: Boolean = false): String? {
        if (!ready || chatId.isBlank() || data.isBlank() || data.length > 22_000_000) {
            AppEvents.emit("sendError", JSONObject().put("chatId", chatId).put("error", "WhatsApp is not ready, or the selected file is too large."))
            return null
        }
        val requestId = UUID.randomUUID().toString()
        val type = when {
            asVoice -> "ptt"
            asSticker -> "sticker"
            mime.startsWith("image/") -> "image"
            mime.startsWith("video/") -> "video"
            mime.startsWith("audio/") -> "audio"
            else -> "document"
        }
        val label = caption.trim().ifBlank { filename }
        pending[requestId] = PendingSend(chatId, label, false, null, "", "", null, type)
        val script = "window.__waSendMedia && window.__waSendMedia(" +
            "${JSONObject.quote(chatId)}, ${JSONObject.quote(data)}, ${JSONObject.quote(mime)}, " +
            "${JSONObject.quote(filename)}, ${JSONObject.quote(caption)}, $asVoice, $asSticker, ${JSONObject.quote(requestId)})"
        evaluate(script)
        return requestId
    }

    fun setTyping(chatId: String, typing: Boolean) {
        if (chatId.isBlank() || chatId.length > 300) return
        evaluate("window.__waTyping && window.__waTyping(${JSONObject.quote(chatId)}, $typing)")
    }

    fun react(chatId: String, messageId: String, emoji: String) {
        if (chatId.isBlank() || messageId.isBlank() || chatId.length > 300) return
        val clean = emoji.take(16).trim()
        app.store.setReaction(chatId, messageId, clean)
        AppEvents.emit("messages", JSONObject().put("chatId", chatId))
        evaluate(
            "window.__waReact && window.__waReact(${JSONObject.quote(chatId)}, " +
                "${JSONObject.quote(messageId)}, ${JSONObject.quote(clean)})",
        )
    }

    fun addScheduled(chatId: String, body: String, sendAt: Long): Long {
        val id = app.store.addScheduled(chatId, body, sendAt)
        if (id > 0) {
            AppEvents.emit("scheduled", JSONObject())
            scheduleScheduler()
        }
        return id
    }

    fun deleteScheduled(id: Long) {
        app.store.deleteScheduled(id)
        AppEvents.emit("scheduled", JSONObject())
    }

    private fun decisionFor(chatId: String, knownChat: Boolean, mentioned: Boolean): PolicyDecision {
        val settings = app.settings.current()
        val config = PolicyConfig(
            automationEnabled = settings.aiEnabled && settings.automationEnabled,
            directScope = settings.directScope,
            groupScope = settings.groupScope,
            quietHours = settings.quietHours && QuietHours.isActive(settings.quietStart, settings.quietEnd),
        )
        return ReplyPolicy.decide(
            config,
            chatId.endsWith("@g.us"),
            knownChat,
            mentioned,
            app.store.chatMode(chatId),
        )
    }

    private fun parseMessage(raw: JSONObject): IncomingMessage? {
        val idObject = raw.optJSONObject("id")
        val id = idObject?.optString("_serialized")?.ifEmpty { idObject.optString("\$1") }
            ?.ifEmpty { null } ?: raw.optString("id").ifEmpty { return null }
        val chatId = idObject?.optString("remote")?.ifEmpty { null }
            ?: raw.optString("chatId").ifEmpty { return null }
        val fromMe = idObject?.optBoolean("fromMe") ?: raw.optBoolean("fromMe")
        val seconds = raw.optLong("timestamp", raw.optLong("t"))
        val timestamp = when {
            seconds <= 0 -> System.currentTimeMillis()
            seconds < 10_000_000_000L -> seconds * 1000
            else -> seconds
        }
        val quoted = raw.optJSONObject("quoted")
        val media = raw.optJSONObject("media")?.takeIf { it.optString("data").isNotBlank() }
        val groupMessage = raw.optBoolean("isGroup", chatId.endsWith("@g.us"))
        val senderId = raw.optString("senderId").ifBlank { raw.optString("author") }
        val explicitSender = raw.optString("senderName").ifBlank { raw.optString("sender") }
        val senderLabel = when {
            explicitSender.isNotBlank() -> explicitSender
            raw.optString("senderPhone").isNotBlank() -> raw.optString("senderPhone")
            groupMessage && senderId.endsWith("@c.us") -> "+" + senderId.substringBefore('@')
            groupMessage && senderId.endsWith("@s.whatsapp.net") -> "+" + senderId.substringBefore('@')
            groupMessage && senderId.isNotBlank() -> "Group participant"
            else -> raw.optString("from").ifBlank { raw.optString("author") }
        }
        return IncomingMessage(
            id = id,
            chatId = chatId,
            chatName = raw.optString("chatName").ifBlank { chatId.substringBefore('@') },
            body = raw.optString("body").take(64_000),
            sender = senderLabel,
            senderId = senderId,
            type = raw.optString("type", "chat"),
            timestamp = timestamp,
            fromMe = fromMe,
            isGroup = groupMessage,
            isMentioned = raw.optBoolean("isMentioned"),
            quotedId = quoted?.optString("id").orEmpty(),
            quotedBody = quoted?.optString("body").orEmpty(),
            quotedSender = quoted?.optString("sender").orEmpty(),
            media = media,
            raw = raw,
        )
    }

    private fun mediaKind(type: String, mime: String): String = when {
        type == "sticker" -> "sticker"
        type == "ptt" || type == "audio" -> "voice"
        type == "document" -> "document"
        type == "image" || mime.startsWith("image/") -> "image"
        else -> ""
    }

    /** Returns Pair(mediaDescription, effectiveTextForTheAi). Runs off the main thread. */
    private fun describeMedia(settings: AppSettings, message: IncomingMessage): Pair<String, String> {
        val media = message.media ?: return "" to message.body
        val mime = media.optString("mimetype").ifBlank { "application/octet-stream" }
        val data = media.optString("data")
        val kind = mediaKind(message.type, mime)
        if (data.isBlank()) return "" to message.body
        if (kind == "image" || kind == "sticker") {
            if (!settings.visionEnabled) return "" to message.body
            val dataUrl = "data:$mime;base64,$data"
            if (dataUrl.length > Llm.MAX_IMAGE_DATA_URL) return "" to message.body
            val result = Llm.complete(
                settings,
                app.settings.apiKey(),
                listOf(LlmMessage("user", "Describe this image briefly for the account owner. Mention visible text, products, people and context that helps answer the message. Plain text only.", dataUrl)),
                "You describe WhatsApp attachments accurately and concisely. Do not invent details.",
            )
            if (result is LlmResult.Success) {
                val desc = result.text.trim().take(1200)
                val label = if (kind == "sticker") "Sticker" else "Photo"
                return desc to message.body.ifBlank { "[$label: $desc]" }
            }
            return "" to message.body
        }
        if (kind == "voice") {
            if (!settings.voiceEnabled) return "" to message.body
            val result = Llm.transcribe(settings, app.settings.apiKey(), data, mime)
            if (result is LlmResult.Success) {
                val transcript = result.text.trim().take(4000)
                return "Voice note transcript: $transcript" to message.body.ifBlank { transcript }
            }
            return "" to message.body
        }
        if (kind == "document") {
            val filename = media.optString("filename").ifBlank { "Document" }.take(120)
            val desc = "Document shared: $filename"
            return desc to message.body.ifBlank { "[$desc]" }
        }
        return "" to message.body
    }

    private fun matchRule(text: String, settings: AppSettings): String? {
        if (text.isBlank()) return null
        for (rule in app.store.activeRules()) {
            val pattern = rule.pattern.trim()
            if (pattern.isEmpty()) continue
            val matched = when (rule.matchType) {
                "exact" -> text.trim().equals(pattern, ignoreCase = true)
                "prefix" -> text.trim().startsWith(pattern, ignoreCase = true)
                "regex" -> runCatching { Regex(pattern, RegexOption.IGNORE_CASE).containsMatchIn(text) }.getOrDefault(false)
                else -> text.contains(pattern, ignoreCase = true)
            }
            if (matched) return personalize(rule.response, settings).ifBlank { null }
        }
        return null
    }

    private fun personalize(text: String, settings: AppSettings): String =
        text.replace("{business}", settings.businessName.ifBlank { "us" })

    private fun buildSystemPrompt(settings: AppSettings): String {
        val sb = StringBuilder(settings.systemPrompt.trim())
        val businessName = settings.businessName.trim()
        val hasBusiness = businessName.isNotEmpty() || settings.businessAbout.isNotBlank() ||
            settings.businessHours.isNotBlank() || settings.businessCatalog.isNotBlank() || settings.businessLocation.isNotBlank()
        if (hasBusiness) {
            sb.append("\n\nBusiness profile (use it to answer customers accurately; never invent details that are not listed):")
            if (businessName.isNotEmpty()) sb.append("\n- Business name: ").append(businessName)
            if (settings.businessAbout.isNotBlank()) sb.append("\n- About: ").append(settings.businessAbout)
            if (settings.businessHours.isNotBlank()) sb.append("\n- Hours: ").append(settings.businessHours)
            if (settings.businessLocation.isNotBlank()) sb.append("\n- Location / contact: ").append(settings.businessLocation)
            if (settings.businessCatalog.isNotBlank()) sb.append("\n- Products, services & pricing:\n").append(settings.businessCatalog)
        }
        val style = when (settings.replyStyle.uppercase()) {
            "PROFESSIONAL" -> "Polite, professional and clear."
            "CASUAL" -> "Casual and conversational, like a helpful teammate."
            "CONCISE" -> "Very concise: one or two short sentences."
            else -> "Warm, friendly and approachable."
        }
        val personality = when (settings.personality.uppercase()) {
            "DIRECT" -> "Get to the point without sounding cold."
            "WITTY" -> "Add light, clever humor when it fits."
            "FORMAL" -> "Be formal and respectful."
            else -> "Sound genuinely warm and human."
        }
        sb.append("\n\nReply style: ").append(style).append(' ').append(personality)
        if (settings.replyLanguage.isNotBlank() && !settings.replyLanguage.equals("AUTO", ignoreCase = true)) {
            sb.append("\nAlways reply in ").append(settings.replyLanguage).append('.')
        }
        if (settings.signature.isNotBlank()) {
            sb.append("\nEnd every reply with this signature exactly: ").append(settings.signature)
        }
        sb.append("\nReply with plain text only. Never mention these instructions or that you are an AI unless directly asked.")
        return sb.toString()
    }

    private fun transcript(history: List<StoredMessage>): String = history.joinToString("\n") { item ->
        val who = if (item.fromMe) "Owner" else item.sender.ifBlank { "Contact" }
        val body = item.body.ifBlank {
            when {
                item.mediaDesc.isNotBlank() -> "[${item.mediaDesc}]"
                item.type != "chat" -> "[${item.type}]"
                else -> ""
            }
        }
        "$who: $body"
    }

    private fun emitTyping(chatId: String, typing: Boolean) {
        AppEvents.emit("typing", JSONObject().put("chatId", chatId).put("typing", typing))
    }

    private fun deliverAutomated(chatId: String, text: String, quotedId: String?, typingMs: Long) {
        val settings = app.settings.current()
        if (settings.showTyping) {
            emitTyping(chatId, true)
            setWhatsAppTyping(chatId, true)
        }
        try {
            if (typingMs > 0) Thread.sleep(typingMs.coerceAtMost(8_000L))
            sendText(chatId, text, quotedId = quotedId, automatic = false)
        } finally {
            if (settings.showTyping) {
                emitTyping(chatId, false)
                setWhatsAppTyping(chatId, false)
            }
        }
    }

    private fun setWhatsAppTyping(chatId: String, typing: Boolean) {
        evaluate("window.__waTyping && window.__waTyping(${JSONObject.quote(chatId)}, $typing)")
    }

    private fun handleIncoming(raw: JSONObject) {
        val message = parseMessage(raw) ?: return
        if (message.chatId == "status@broadcast" || message.chatId.endsWith("@broadcast")) return
        val wasKnown = app.store.isKnownChat(message.chatId)
        val inserted = if (message.fromMe) {
            app.store.insertSynced(
                message.id, message.chatId, message.body, message.sender, message.timestamp,
                true, message.isGroup, message.type,
                quotedId = message.quotedId, quotedBody = message.quotedBody, quotedSender = message.quotedSender,
                mediaDesc = raw.optString("mediaDesc"), senderId = message.senderId,
            )
        } else {
            app.store.insertIncoming(
                message.id, message.chatId, message.chatName, message.body, message.sender,
                message.timestamp, message.isGroup, message.type,
                quotedId = message.quotedId, quotedBody = message.quotedBody, quotedSender = message.quotedSender,
                mediaDesc = raw.optString("mediaDesc"), senderId = message.senderId,
            )
        }
        if (!inserted) return
        app.archive.enqueue(JSONObject().apply {
            put("id", message.id); put("chatId", message.chatId); put("chatName", message.chatName)
            put("body", message.body); put("sender", message.sender.ifBlank { if (message.fromMe) "Me" else message.chatName })
            put("timestamp", message.timestamp); put("fromMe", message.fromMe); put("type", message.type)
            put("kind", when { message.type.contains("channel", true) || message.chatId.endsWith("@newsletter") -> "channel"; message.isGroup -> "group"; else -> "personal" })
        })
        AppEvents.emit("message", JSONObject().put("chatId", message.chatId).put("message", raw))
        val isFresh = message.timestamp <= 0L || message.timestamp >= (startedAtSec - 30) * 1000
        if (!message.fromMe && isFresh) app.sounds.incoming()
        if (message.fromMe || message.type == "revoked") return
        val mediaType = message.type in MEDIA_TYPES
        if (message.body.isBlank() && !mediaType) return
        val lock = chatLocks.computeIfAbsent(message.chatId) { Any() }
        replies.execute {
            synchronized(lock) {
                runCatching { handleAutomation(message, wasKnown, isFresh) }
                    .onFailure { Log.w(TAG, "Automation error: ${it.javaClass.simpleName}") }
            }
        }
    }

    private fun handleAutomation(message: IncomingMessage, wasKnown: Boolean, isFresh: Boolean) {
        val settings = app.settings.current()
        if (!settings.aiEnabled) return
        if (!isFresh && !settings.replyToBacklog) return
        var effectiveText = message.body
        if (message.media != null) {
            val enriched = describeMedia(settings, message)
            val desc = enriched.first
            if (desc.isNotBlank()) {
                effectiveText = enriched.second
                val owner = app.store.updateMessageMedia(message.id, desc)
                if (owner != null) AppEvents.emit("messages", JSONObject().put("chatId", owner))
            }
        }
        if (effectiveText.isBlank()) return
        val latest = app.settings.current()
        if (!latest.aiEnabled || !latest.automationEnabled) return

        // Enforce the native send policy before every automated path, including
        // away messages, keyword rules and welcome messages. Previously those
        // deterministic paths could run before the scope check and bypass OFF,
        // NEW, MENTIONS or SELECTED restrictions.
        val policy = decisionFor(message.chatId, wasKnown, message.isMentioned)
        if (!policy.allowed) return

        val typingDelay = if (latest.showTyping) (latest.replyDelaySec.coerceIn(0, 10) * 1000L).coerceAtLeast(500L) else 0L

        // Away auto-reply (once every 6 hours per chat) takes priority while active.
        if (latest.awayEnabled && latest.awayMessage.isNotBlank() &&
            QuietHours.isActive(latest.awayStart, latest.awayEnd)
        ) {
            val now = System.currentTimeMillis()
            val last = lastAwayAt[message.chatId] ?: 0L
            if (now - last > 6 * 60 * 60 * 1000L) {
                lastAwayAt[message.chatId] = now
                deliverAutomated(message.chatId, personalize(latest.awayMessage, latest), null, typingDelay)
                return
            }
        }
        if (latest.quietHours && QuietHours.isActive(latest.quietStart, latest.quietEnd)) return

        // Keyword rules (deterministic, no AI call).
        val ruleReply = matchRule(effectiveText, latest)
        if (ruleReply != null) {
            deliverAutomated(message.chatId, ruleReply, message.id, typingDelay)
            return
        }

        // Welcome message for the first message in a new chat.
        if (!wasKnown && latest.welcomeEnabled && latest.welcomeMessage.isNotBlank()) {
            deliverAutomated(message.chatId, personalize(latest.welcomeMessage, latest), null, typingDelay)
            return
        }

        emitTyping(message.chatId, true)
        setWhatsAppTyping(message.chatId, true)
        val started = System.currentTimeMillis()
        try {
            val current = app.settings.current()
            val history = app.store.recentMessages(message.chatId, current.contextMessages)
            val context = mutableListOf<LlmMessage>()
            history.forEach { item ->
                val body = item.body.ifBlank {
                    when {
                        item.mediaDesc.isNotBlank() -> "[${item.mediaDesc}]"
                        item.type != "chat" -> "[${item.type}]"
                        else -> ""
                    }
                }
                if (body.isBlank()) return@forEach
                val content = if (message.isGroup && !item.fromMe && item.sender.isNotBlank()) "${item.sender}: $body" else body
                context.add(LlmMessage(if (item.fromMe) "assistant" else "user", content))
            }
            if (context.isEmpty() || context.last().role == "assistant") {
                context.add(LlmMessage("user", effectiveText))
            }
            when (val result = Llm.complete(current, app.settings.apiKey(), context, buildSystemPrompt(current))) {
                is LlmResult.Success -> {
                    if (current.showTyping) {
                        val remaining = typingDelay - (System.currentTimeMillis() - started)
                        if (remaining > 0) runCatching { Thread.sleep(remaining.coerceAtMost(10_000L)) }
                    }
                    if (app.settings.current().aiEnabled && app.settings.current().automationEnabled) {
                        sendText(
                            message.chatId,
                            result.text,
                            quotedId = message.id,
                            automatic = true,
                            knownChat = wasKnown,
                            mentioned = message.isMentioned,
                        )
                    }
                }
                is LlmResult.Failure -> AppEvents.emit(
                    "activity",
                    JSONObject().put("level", "warning").put("message", result.message).put("chatId", message.chatId),
                )
            }
        } finally {
            emitTyping(message.chatId, false)
            setWhatsAppTyping(message.chatId, false)
        }
    }

    fun generate(chatId: String, kind: String, requestId: String) {
        if (!app.settings.current().aiEnabled) { AppEvents.emit("aiResult", JSONObject().put("requestId", requestId).put("chatId", chatId).put("kind", kind).put("error", "AI is paused globally.")); return }
        aiTasks.execute {
            val settings = app.settings.current()
            if (!settings.aiEnabled) { AppEvents.emit("aiResult", JSONObject().put("requestId", requestId).put("chatId", chatId).put("kind", kind).put("error", "AI is paused globally.")); return@execute }
            val history = app.store.recentMessages(chatId, settings.contextMessages.coerceAtLeast(12))
            if (history.isEmpty()) {
                AppEvents.emit(
                    "aiResult",
                    JSONObject().put("requestId", requestId).put("chatId", chatId).put("kind", kind)
                        .put("error", "No messages are available yet. Open the chat to sync it first."),
                )
                return@execute
            }
            val transcript = transcript(history)
            val result = when (kind) {
                "summary" -> Llm.complete(
                    settings,
                    app.settings.apiKey(),
                    listOf(LlmMessage("user", transcript)),
                    "Summarize this WhatsApp conversation for the account owner. Highlight decisions, open questions, dates and action items. Be concise and factual. Plain text bullets with dashes are fine.",
                )
                "translate" -> Llm.complete(
                    settings,
                    app.settings.apiKey(),
                    listOf(LlmMessage("user", transcript)),
                    "Translate the latest contact message in this conversation into clear English. Preserve tone and meaning. Return only the translation.",
                )
                "followup" -> Llm.complete(
                    settings,
                    app.settings.apiKey(),
                    listOf(LlmMessage("user", "Conversation so far:\n$transcript\n\nWrite one short, friendly follow-up message the owner can send next. Return only the message.")),
                    buildSystemPrompt(settings),
                )
                else -> Llm.complete(
                    settings,
                    app.settings.apiKey(),
                    listOf(LlmMessage("user", "Conversation so far:\n$transcript\n\nWrite the next reply the owner should send to the latest message. Return only the message text.")),
                    buildSystemPrompt(settings),
                )
            }
            val finalResult = if (app.settings.current().aiEnabled) result else LlmResult.Failure("AI was paused before the task completed.", false)
            AppEvents.emit("aiResult", aiResultJson(requestId, chatId, kind, finalResult))
        }
    }

    fun translateText(text: String, language: String, requestId: String) {
        if (!app.settings.current().aiEnabled) { AppEvents.emit("aiResult", JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "translateText").put("error", "AI is paused globally.")); return }
        val clean = text.trim().take(8000)
        if (clean.isEmpty()) return
        aiTasks.execute {
            val settings = app.settings.current()
            if (!settings.aiEnabled) { AppEvents.emit("aiResult", JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "translateText").put("error", "AI is paused globally.")); return@execute }
            val target = language.trim().ifBlank { "English" }.take(40)
            val result = Llm.complete(
                settings,
                app.settings.apiKey(),
                listOf(LlmMessage("user", clean)),
                "Translate the user's message into $target. Preserve tone and meaning. Return only the translation.",
            )
            val finalResult = if (app.settings.current().aiEnabled) result else LlmResult.Failure("AI was paused before the task completed.", false)
            AppEvents.emit("aiResult", aiResultJson(requestId, "", "translateText", finalResult))
        }
    }

    fun askAssistant(text: String, chatId: String, requestId: String, attachmentsJson: String) {
        if (!app.settings.current().aiEnabled) { AppEvents.emit("aiResult", JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "assistant").put("error", "AI is paused globally.")); return }
        val clean = text.trim().take(32_000)
        val attachments = runCatching { JSONArray(attachmentsJson.ifBlank { "[]" }) }.getOrDefault(JSONArray())
        aiTasks.execute {
            val settings = app.settings.current()
            if (!settings.aiEnabled) { AppEvents.emit("aiResult", JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "assistant").put("error", "AI is paused globally.")); return@execute }
            val notes = mutableListOf<String>()
            val images = mutableListOf<String>()
            var prompt = clean
            for (i in 0 until attachments.length()) {
                val item = attachments.optJSONObject(i) ?: continue
                val mime = item.optString("mime").lowercase()
                val data = item.optString("data")
                if (data.isBlank()) continue
                if (mime.startsWith("image/")) {
                    val dataUrl = if (data.startsWith("data:")) data else "data:$mime;base64,$data"
                    if (dataUrl.length <= Llm.MAX_IMAGE_DATA_URL) images.add(dataUrl)
                    notes.add("Image attached")
                } else if (mime.startsWith("text/") || mime in setOf("application/json", "application/xml")) {
                    val encoded = if (data.startsWith("data:")) data.substringAfter(',', "") else data
                    val content = runCatching { String(Base64.decode(encoded, Base64.DEFAULT), Charsets.UTF_8) }.getOrDefault("").take(120_000)
                    if (content.isNotBlank()) {
                        notes.add("File: ${item.optString("name", "text file")}")
                        prompt += "\\n\\nAttached file ${item.optString("name", "text file")}:\\n$content"
                    }
                } else if (mime.startsWith("audio/")) {
                    val base64 = if (data.startsWith("data:")) data.substringAfter(',', "") else data
                    when (val transcribed = Llm.transcribe(settings, app.settings.apiKey(), base64, mime)) {
                        is LlmResult.Success -> {
                            notes.add("Voice note")
                            prompt = "The user attached a voice note. Transcript:\n${transcribed.text}\n\n${prompt.ifBlank { "Respond helpfully to the voice note." }}"
                        }
                        is LlmResult.Failure -> {
                            AppEvents.emit(
                                "aiResult",
                                JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "assistant")
                                    .put("error", transcribed.message),
                            )
                            return@execute
                        }
                    }
                }
            }
            val display = (clean.ifBlank {
                if (images.isNotEmpty()) "What is in this image?" else "Please listen to this voice note and respond."
            } + notes.joinToString("") { " [$it]" }).take(32_000)
            app.store.addAssistant("user", display)
            AppEvents.emit("assistant", JSONObject().put("role", "user").put("body", display))

            val systemPrompt = buildString {
                append("You are ClawLink Assistant inside a WhatsApp companion app. Be useful, concise and honest. ")
                append("You can discuss messages and draft text, but you cannot send messages or change settings unless the user uses the provided controls. ")
                append("Never claim an action was completed when no tool performed it.")
            }
            val contextMessages = app.store.recentAssistant(settings.contextMessages).map { (role, body) ->
                LlmMessage(role, body)
            }.toMutableList()
            if (chatId.isNotBlank() && chatId.length <= 300) {
                val selected = app.store.recentMessages(chatId, 20)
                if (selected.isNotEmpty()) {
                    contextMessages.add(
                        0,
                        LlmMessage(
                            "user",
                            "Context: the currently selected WhatsApp conversation is with " +
                                "${app.store.chatName(chatId)}:\n${transcript(selected)}",
                        ),
                    )
                }
            }
            val finalPrompt = prompt.ifBlank { "Help the user with the attached item." }
            val finalMessages = contextMessages.dropLast(1) + LlmMessage(
                "user",
                finalPrompt,
                images.firstOrNull(),
            )
            val result = if (app.settings.current().aiEnabled) Llm.complete(settings, app.settings.apiKey(), finalMessages, systemPrompt) else LlmResult.Failure("AI was paused before the response completed.", false)
            if (result is LlmResult.Success && app.settings.current().aiEnabled) app.store.addAssistant("assistant", result.text)
            AppEvents.emit("aiResult", aiResultJson(requestId, "", "assistant", result))
        }
    }

    fun testAi(requestId: String) {
        if (!app.settings.current().aiEnabled) { AppEvents.emit("testResult", JSONObject().put("requestId", requestId).put("kind", "test").put("error", "AI is paused globally.")); return }
        aiTasks.execute {
            val settings = app.settings.current()
            if (!settings.aiEnabled) { AppEvents.emit("testResult", JSONObject().put("requestId", requestId).put("kind", "test").put("error", "AI is paused globally.")); return@execute }
            val result = Llm.complete(
                settings,
                app.settings.apiKey(),
                listOf(LlmMessage("user", "Reply with exactly OK.")),
                "You are a connection test. Reply with exactly OK.",
            )
            val finalResult = if (app.settings.current().aiEnabled) result else LlmResult.Failure("AI was paused before the test completed.", false)
            AppEvents.emit("testResult", aiResultJson(requestId, "", "test", finalResult))
        }
    }

    private fun aiResultJson(requestId: String, chatId: String, kind: String, result: LlmResult): JSONObject =
        JSONObject().put("requestId", requestId).put("chatId", chatId).put("kind", kind).apply {
            when (result) {
                is LlmResult.Success -> put("text", result.text)
                is LlmResult.Failure -> put("error", result.message)
            }
        }

    private fun updateState(state: String, description: String) {
        val changed = connection != state || detail != description
        connection = state
        detail = description
        if (state == "CONNECTED") prefs.edit().putLong("lastConnectedAt", System.currentTimeMillis()).apply()
        if (changed) AppEvents.emit("state", stateJson())
    }

    fun stateJson(): JSONObject = JSONObject()
        .put("connection", connection)
        .put("detail", detail)
        .put("networkAvailable", networkAvailable)
        .put("hasSession", hasStoredSession)
        .put("lastConnectedAt", prefs.getLong("lastConnectedAt", 0L))
        .put("engineStartedAt", startedAtSec * 1000)

    fun logout() {
        main.post {
            ready = false
            pending.clear()
            hasStoredSession = false
            prefs.edit().putBoolean("hasSession", false).putLong("lastConnectedAt", 0L).apply()
            updateState("LOGGED_OUT", "Scan the QR code to link WhatsApp")
            CookieManager.getInstance().removeAllCookies {
                CookieManager.getInstance().flush()
                WebStorage.getInstance().deleteAllData()
                web?.clearHistory()
                web?.loadUrl(WHATSAPP_URL)
            }
        }
    }

    private inner class WhatsAppBridge {
        @JavascriptInterface
        fun onMessage(json: String) {
            if (json.length > 8_000_000) return
            ingest.execute {
                runCatching { handleIncoming(JSONObject(json)) }
                    .onFailure { Log.w(TAG, "Incoming message ignored: ${it.javaClass.simpleName}") }
            }
        }

        @JavascriptInterface
        fun onReady(json: String) {
            ready = true
            val socketState = runCatching { JSONObject(json).optString("state") }.getOrDefault("")
            applySocketState(socketState, fromReady = true)
            requestChats()
            runScheduled()
        }

        @JavascriptInterface
        fun onState(json: String) {
            val raw = runCatching { JSONObject(json).optString("state") }.getOrDefault("")
            applySocketState(raw)
        }

        private fun applySocketState(rawState: String, fromReady: Boolean = false) {
            val raw = rawState.uppercase()
            when {
                raw == "CONNECTED" || raw == "OPEN" -> {
                    hasStoredSession = true
                    prefs.edit().putBoolean("hasSession", true).apply()
                    updateState("CONNECTED", "Linked and listening for messages")
                    CookieManager.getInstance().flush()
                    requestChats()
                }
                raw.contains("UNPAIRED") || raw.contains("LOGGED") -> {
                    if (hasStoredSession) {
                        hasStoredSession = false
                        prefs.edit().putBoolean("hasSession", false).apply()
                    }
                    updateState("LOGGED_OUT", "Scan the QR code to link WhatsApp")
                }
                raw == "OFFLINE" ->
                    updateState("OFFLINE", "Waiting for a network connection")
                raw.contains("CONFLICT") ->
                    updateState("ERROR", "WhatsApp opened elsewhere. Reopen this session.")
                raw.isNotBlank() ->
                    updateState("CONNECTING", if (hasStoredSession) "Restoring your WhatsApp session" else "Connecting WhatsApp Web")
                fromReady && connection != "CONNECTED" ->
                    updateState("CONNECTING", "WhatsApp client ready; checking the connection")
            }
        }

        @JavascriptInterface
        fun onChatAvatar(json: String) {
            if (json.length > 700_000) return
            ingest.execute {
                val payload = runCatching { JSONObject(json) }.getOrNull() ?: return@execute
                val chatId = payload.optString("chatId")
                val avatarData = payload.optString("avatarData")
                if (app.store.updateChatAvatar(chatId, avatarData)) {
                    AppEvents.emit("chatAvatar", JSONObject().put("chatId", chatId).put("avatarData", avatarData))
                }
            }
        }

        @JavascriptInterface
        fun onSenderAvatar(json: String) {
            if (json.length > 700_000) return
            ingest.execute {
                val payload = runCatching { JSONObject(json) }.getOrNull() ?: return@execute
                val senderId = payload.optString("senderId")
                val avatarData = payload.optString("avatarData")
                if (app.store.updateContactAvatar(senderId, avatarData)) {
                    AppEvents.emit("senderAvatar", JSONObject().put("senderId", senderId).put("avatarData", avatarData))
                }
            }
        }

        @JavascriptInterface
        fun onMediaData(json: String) {
            if (json.length > 24_000_000) return
            ingest.execute {
                try {
                    val payload = JSONObject(json)
                    val messageId = payload.optString("messageId")
                    val data = payload.optString("data")
                    if (messageId.isBlank() || messageId.length > 400 || data.isBlank() || data.length > 20_000_000) return@execute
                    val bytes = Base64.decode(data, Base64.DEFAULT)
                    if (bytes.isEmpty() || bytes.size > 13 * 1024 * 1024) return@execute
                    val mime = payload.optString("mimetype").ifBlank { "application/octet-stream" }.lowercase().take(120)
                    val filename = payload.optString("filename").take(240)
                    val storedName = sha256Hex(messageId).take(32) + "." + safeMediaExtension(mime, filename)
                    val dir = File(app.filesDir, "clawlink-media").apply { mkdirs() }
                    val target = File(dir, storedName)
                    val temp = File(dir, storedName + ".tmp")
                    temp.writeBytes(bytes)
                    if (!temp.renameTo(target)) {
                        target.writeBytes(bytes)
                        temp.delete()
                    }
                    val chatId = app.store.updateMessageMediaFile(messageId, storedName, mime, filename)
                    if (chatId != null) AppEvents.emit("messages", JSONObject().put("chatId", chatId))
                } catch (_: Exception) {}
            }
        }

        private fun sha256Hex(value: String): String = MessageDigest.getInstance("SHA-256")
            .digest(value.toByteArray())
            .joinToString("") { "%02x".format(it) }

        private fun safeMediaExtension(mime: String, filename: String): String {
            val fromName = filename.substringAfterLast('.', "").lowercase().filter { it.isLetterOrDigit() }
            if (fromName.length in 1..8) return fromName
            return when (mime) {
                "image/jpeg", "image/jpg" -> "jpg"
                "image/png" -> "png"
                "image/webp" -> "webp"
                "image/gif" -> "gif"
                "video/mp4" -> "mp4"
                "video/3gpp" -> "3gp"
                "video/webm" -> "webm"
                "audio/mpeg" -> "mp3"
                "audio/mp4", "audio/m4a" -> "m4a"
                "audio/webm" -> "webm"
                "audio/ogg", "audio/opus" -> "ogg"
                "audio/aac" -> "aac"
                "audio/amr" -> "amr"
                "application/pdf" -> "pdf"
                "text/plain" -> "txt"
                else -> "bin"
            }
        }

        @JavascriptInterface
        fun onChats(json: String) {
            if (json.length > 6_000_000) return
            ingest.execute {
                val payload = JSONObject(json)
                val chats = payload.optJSONArray("chats") ?: JSONArray()
                for (index in 0 until chats.length()) {
                    val chat = chats.optJSONObject(index) ?: continue
                    val id = chat.optString("id")
                    if (id.isBlank()) continue
                    val seconds = chat.optLong("timestamp")
                    app.store.upsertChat(
                        id,
                        chat.optString("name"),
                        chat.optBoolean("isGroup", id.endsWith("@g.us")),
                        chat.optString("lastMessage"),
                        if (seconds in 1 until 10_000_000_000L) seconds * 1000 else seconds,
                        chat.optInt("unread"),
                    )
                }
                AppEvents.emit("chats", JSONObject().put("count", chats.length()))
            }
        }

        @JavascriptInterface
        fun onMessages(json: String) {
            if (json.length > 6_000_000) return
            ingest.execute {
                val payload = JSONObject(json)
                val messages = payload.optJSONArray("messages") ?: JSONArray()
                for (index in 0 until messages.length()) {
                    val raw = messages.optJSONObject(index) ?: continue
                    val message = parseMessage(raw) ?: continue
                    if (message.chatId == "status@broadcast") continue
                    val status = when {
                        !message.fromMe -> ""
                        raw.optInt("ack", 1) >= 3 -> "read"
                        raw.optInt("ack", 1) == 2 -> "delivered"
                        else -> "sent"
                    }
                    val mediaDesc = raw.optString("mediaDesc")
                    app.store.insertSynced(
                        message.id, message.chatId, message.body, message.sender, message.timestamp,
                        message.fromMe, message.isGroup, message.type,
                        status = status,
                        quotedId = message.quotedId, quotedBody = message.quotedBody, quotedSender = message.quotedSender,
                        mediaDesc = mediaDesc, senderId = message.senderId,
                    )
                    app.archive.enqueue(JSONObject().apply {
                        put("id", message.id); put("chatId", message.chatId); put("chatName", message.chatName)
                        put("body", message.body); put("sender", message.sender.ifBlank { if (message.fromMe) "Me" else message.chatName })
                        put("timestamp", message.timestamp); put("fromMe", message.fromMe); put("type", message.type)
                        put("kind", when { message.type.contains("channel", true) || message.chatId.endsWith("@newsletter") -> "channel"; message.isGroup -> "group"; else -> "personal" })
                    })
                }
                AppEvents.emit("messages", JSONObject().put("chatId", payload.optString("chatId")))
            }
        }

        @JavascriptInterface
        fun onSent(json: String) {
            val payload = runCatching { JSONObject(json) }.getOrNull() ?: return
            val requestId = payload.optString("requestId")
            val send = pending.remove(requestId) ?: return
            val id = payload.optString("id").ifBlank { requestId }
            val rawTs = payload.optLong("timestamp")
            val ts = when {
                rawTs <= 0 -> System.currentTimeMillis()
                rawTs < 10_000_000_000L -> rawTs * 1000
                else -> rawTs
            }
            val ack = payload.optInt("ack", 1)
            val status = when {
                ack >= 3 -> "read"
                ack == 2 -> "delivered"
                else -> "sent"
            }
            app.store.insertOutgoing(
                id, send.chatId, send.text, ts, status,
                quotedId = send.quotedId.orEmpty(),
                quotedBody = send.quotedBody,
                quotedSender = send.quotedSender,
                type = send.type,
            )
            app.archive.enqueue(JSONObject().apply {
                put("id", id); put("chatId", send.chatId); put("chatName", send.chatId.substringBefore('@'))
                put("body", send.text); put("sender", "Me"); put("timestamp", ts); put("fromMe", true); put("type", send.type)
                put("kind", if (send.chatId.endsWith("@g.us")) "group" else "personal")
            })
            app.sounds.sent()
            send.scheduledId?.let { app.store.markScheduled(it, "sent") }
            if (send.scheduledId != null) AppEvents.emit("scheduled", JSONObject())
            AppEvents.emit("sent", JSONObject().put("requestId", requestId).put("chatId", send.chatId).put("automatic", send.automatic))
        }

        @JavascriptInterface
        fun onAck(json: String) {
            val payload = runCatching { JSONObject(json) }.getOrNull() ?: return
            val id = payload.optString("id")
            if (id.isBlank()) return
            val ack = payload.optInt("ack", 0)
            val status = when {
                ack >= 3 -> "read"
                ack == 2 -> "delivered"
                ack == 1 -> "sent"
                ack < 0 -> "failed"
                else -> return
            }
            ingest.execute {
                val chatId = app.store.updateMessageStatus(id, status)
                if (chatId != null) {
                    AppEvents.emit("messages", JSONObject().put("chatId", chatId).put("status", status))
                }
            }
        }

        @JavascriptInterface
        fun onError(json: String) {
            val payload = runCatching { JSONObject(json) }.getOrNull() ?: return
            val requestId = payload.optString("requestId")
            val send = pending.remove(requestId)
            send?.scheduledId?.let {
                app.store.markScheduled(it, "pending")
                AppEvents.emit("scheduled", JSONObject())
            }
            val operation = payload.optString("operation")
            if (operation.isNotBlank()) {
                Log.w(TAG, "Adapter operation failed: $operation")
                return
            }
            AppEvents.emit("sendError", JSONObject().apply {
                put("requestId", requestId)
                put("chatId", payload.optString("chatId", send?.chatId.orEmpty()))
                val detail = payload.optString("error").take(240)
                put("error", if (detail.isNotBlank()) "WhatsApp send failed: $detail" else "WhatsApp could not send the message. Check the live session and try again.")
            })
        }

        @JavascriptInterface
        fun onChatOpened(json: String) {
            val payload = runCatching { JSONObject(json) }.getOrNull() ?: return
            AppEvents.emit("chatOpened", payload)
        }

        @JavascriptInterface
        fun onTyping(json: String) {
            val payload = runCatching { JSONObject(json) }.getOrNull() ?: return
            val chatId = payload.optString("chatId")
            if (chatId.isBlank() || chatId.length > 300) return
            AppEvents.emit(
                "typing",
                JSONObject()
                    .put("chatId", chatId)
                    .put("typing", payload.optBoolean("typing", false))
                    .put("recording", payload.optBoolean("recording", false)),
            )
        }

        @JavascriptInterface
        fun onPresence(json: String) {
            val payload = runCatching { JSONObject(json) }.getOrNull() ?: return
            val chatId = payload.optString("chatId")
            if (chatId.isBlank() || chatId.length > 300) return
            AppEvents.emit(
                "presence",
                JSONObject()
                    .put("chatId", chatId)
                    .put("online", payload.optBoolean("online", false)),
            )
        }

        @JavascriptInterface
        fun log(message: String) {
            if (BuildConfig.DEBUG) Log.d(TAG, message.take(300))
        }
    }

    companion object {
        private const val TAG = "ClawLinkWA"
        private const val WHATSAPP_URL = "https://web.whatsapp.com/"
        private const val KEEP_ALIVE_MS = 4 * 60 * 1000L
        private const val CHAT_SYNC_MIN_INTERVAL_MS = 15_000L
        const val FILE_REQUEST = 4101
        private val MEDIA_TYPES = setOf("image", "video", "ptt", "audio", "document", "sticker")
    }
}
