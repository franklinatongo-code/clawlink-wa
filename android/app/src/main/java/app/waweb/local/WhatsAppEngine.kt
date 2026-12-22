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
import android.webkit.RenderProcessGoneDetail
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
    private val sessionIo = Executors.newSingleThreadExecutor()
    private val pending = ConcurrentHashMap<String, PendingSend>()
    private val chatLocks = ConcurrentHashMap<String, Any>()
    private val lastAwayAt = ConcurrentHashMap<String, Long>()
    private val prefs = app.getSharedPreferences("clawlink_session", Context.MODE_PRIVATE)
    private val startedAtSec = System.currentTimeMillis() / 1000
    private var web: WebView? = null
    private var hostActivity: Activity? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private val generation = SessionRetentionPolicy.GenerationGuard()
    private var reconnectAttempts = 0
    private var lastSyncAt = 0L
    private var lastChatRequestAt = 0L
    private var schedulerStarted = false
    private var phonePairingRetry: Runnable? = null
    private var lastObservedHealthEventAt = 0L
    private var staleHealthStrikes = 0
    private val initialMetadata = SessionRetentionPolicy.SessionMetadata.parseWithFallback(
        primaryRaw = prefs.getString("sessionMeta", null),
        backupRaw = prefs.getString("sessionMetaBackup", null),
        fallbackHasSession = prefs.getBoolean("hasSession", prefs.getLong("lastConnectedAt", 0L) > 0L),
        fallbackLastConnectedAt = prefs.getLong("lastConnectedAt", 0L),
    )

    @Volatile private var ready = false
    @Volatile private var loadInFlight = false
    @Volatile private var conflictHalted = initialMetadata.conflictHalted
    @Volatile private var unpairedSinceMs = 0L
    @Volatile private var networkAvailable = true
    @Volatile private var liveRequested = false
    @Volatile private var whatsAppPageLoaded = false
    @Volatile private var hasStoredSession = initialMetadata.hasSession
    @Volatile private var lastConnectedAtMs = initialMetadata.lastConnectedAt
    @Volatile private var connection = when {
        conflictHalted -> "ERROR"
        hasStoredSession -> "STARTING"
        else -> "NOT_LINKED"
    }
    @Volatile private var detail = when {
        conflictHalted -> "WhatsApp opened elsewhere. Auto-reconnect paused; tap Reconnect to resume here."
        hasStoredSession -> "Preparing secure WhatsApp session"
        else -> "No WhatsApp account linked yet"
    }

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

            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                super.onPageStarted(view, url, favicon)
                if (view !== web) return
                if (isWhatsAppUrl(url)) {
                    whatsAppPageLoaded = false
                    ready = false
                    Log.i(TAG, "WhatsApp Web navigation started (gen=${generation.current()})")
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (view !== web) return
                if (isWhatsAppUrl(url)) {
                    whatsAppPageLoaded = true
                    loadInFlight = false
                    injectAdapter()
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?,
            ) {
                if (view !== web) return
                if (request?.isForMainFrame == true) {
                    whatsAppPageLoaded = false
                    loadInFlight = false
                    main.removeCallbacks(readyWatchdogTask)
                    val description = error?.description?.toString()?.take(120).orEmpty()
                    Log.w(TAG, "WhatsApp main-frame load failed: $description")
                    if (!conflictHalted) {
                        updateState("OFFLINE", "WhatsApp page failed to load; checking your connection")
                        scheduleReconnect()
                    }
                }
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: android.webkit.WebResourceResponse?,
            ) {
                if (view !== web) return
                if (request?.isForMainFrame == true) {
                    val status = errorResponse?.statusCode ?: 0
                    Log.w(TAG, "WhatsApp main-frame HTTP error: $status")
                    if (status >= 500) {
                        whatsAppPageLoaded = false
                        loadInFlight = false
                        main.removeCallbacks(readyWatchdogTask)
                        if (!conflictHalted) {
                            updateState("OFFLINE", "WhatsApp is temporarily unavailable (HTTP $status)")
                            scheduleReconnect()
                        }
                    }
                }
            }

            override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
                Log.w(TAG, "WhatsApp WebView renderer exited (didCrash=${detail?.didCrash()}); recreating without clearing session")
                generation.next()
                main.removeCallbacks(readyWatchdogTask)
                ready = false
                whatsAppPageLoaded = false
                loadInFlight = false
                if (view === web) {
                    runCatching { (view?.parent as? ViewGroup)?.removeView(view) }
                    runCatching { view?.removeJavascriptInterface("AndroidWA") }
                    runCatching { view?.destroy() }
                    web = null
                }
                if (hasStoredSession && !conflictHalted) {
                    updateState("CONNECTING", "Recovering WhatsApp session")
                    main.post {
                        start()
                        scheduleReconnect()
                    }
                }
                return true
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

    /** Start the hidden WhatsApp session runtime for in-app pairing and synchronisation. */
    fun requestLive() {
        main.post {
            start()
            if (!liveRequested) {
                if (!networkAvailable) {
                    updateState("OFFLINE", "Waiting for a network connection")
                } else {
                    beginLoad(if (hasStoredSession) "Restoring your WhatsApp session" else "Preparing in-app pairing")
                }
            } else {
                web?.onResume()
            }
        }
    }

    fun cancelPhonePairing() {
        main.post {
            phonePairingRetry?.let { main.removeCallbacks(it) }
            phonePairingRetry = null
            evaluate("window.__clawLinkCancelPhonePairing && window.__clawLinkCancelPhonePairing()")
        }
    }

    fun requestPhonePairing(phoneNumber: String) {
        main.post {
            phonePairingRetry?.let { main.removeCallbacks(it) }
            phonePairingRetry = null
            conflictHalted = false
            requestLive()
            val encoded = org.json.JSONObject.quote(phoneNumber)
            // Retry while the hidden WebView loads; the adapter installs the
            // real WhatsApp DOM automation function once the page is ready.
            var attempts = 0
            val task = object : Runnable {
                override fun run() {
                    if (phonePairingRetry !== this) return
                    val view = web
                    if (view != null && whatsAppPageLoaded) {
                        view.evaluateJavascript("typeof window.__clawLinkRequestPhonePairing === 'function'") { result ->
                            if (phonePairingRetry !== this) return@evaluateJavascript
                            if (result == "true") {
                                phonePairingRetry = null
                                evaluate("window.__clawLinkRequestPhonePairing($encoded)")
                            } else if (++attempts < 90) {
                                main.postDelayed(this, 1000)
                            } else {
                                phonePairingRetry = null
                                AppEvents.emit("phone_pairing", JSONObject()
                                    .put("status", "ERROR")
                                    .put("detail", "WhatsApp loaded, but its in-app pairing controls did not initialize. Reload WhatsApp and try again, or use QR pairing."))
                            }
                        }
                    } else if (++attempts < 90) {
                        main.postDelayed(this, 1000)
                    } else {
                        phonePairingRetry = null
                        AppEvents.emit("phone_pairing", JSONObject()
                            .put("status", "ERROR")
                            .put("detail", "WhatsApp Web did not finish loading. Check your internet connection and try again, or use QR pairing."))
                    }
                }
            }
            phonePairingRetry = task
            main.postDelayed(task, 800)
        }
    }

    private val readyWatchdogTask = Runnable {
        if (!ready && liveRequested && networkAvailable && !conflictHalted) {
            Log.w(TAG, "WhatsApp Web did not report ready within timeout; scheduling reconnect")
            loadInFlight = false
            updateState("OFFLINE", "WhatsApp took too long to respond; retrying")
            scheduleReconnect()
        }
    }

    private fun beginLoad(stateDetail: String) {
        val view = web ?: return
        if (loadInFlight || conflictHalted) return
        liveRequested = true
        loadInFlight = true
        generation.next()
        staleHealthStrikes = 0
        main.removeCallbacks(readyWatchdogTask)
        main.postDelayed(readyWatchdogTask, READY_TIMEOUT_MS)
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
                if (conflictHalted) return
                if (!liveRequested && !hasStoredSession) return
                updateState("CONNECTING", "Network restored; reconnecting WhatsApp")
                main.post { reconnect(userInitiated = false) }
            }

            override fun onLost(network: Network) {
                networkAvailable = manager.activeNetwork != null
                if (!networkAvailable) updateState("OFFLINE", "No network connection")
            }
        }
        networkCallback = callback
        runCatching { manager.registerDefaultNetworkCallback(callback) }
    }

    private fun scheduleReconnect(overrideDelayMs: Long? = null) {
        if (!networkAvailable || conflictHalted) return
        main.removeCallbacks(reconnectTask)
        val delay = overrideDelayMs ?: SessionRetentionPolicy.computeBackoffMs(attempt = reconnectAttempts)
        reconnectAttempts = (reconnectAttempts + 1).coerceAtMost(Int.MAX_VALUE - 1)
        main.postDelayed(reconnectTask, delay)
    }

    private val reconnectTask = Runnable { reconnect(userInitiated = false) }

    fun reconnect(userInitiated: Boolean = true) {
        main.post {
            if (userInitiated && conflictHalted) {
                conflictHalted = false
                persistSessionMetadata(hasStoredSession, lastConnectedAtMs, conflict = false)
            }
            if (conflictHalted) return@post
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
            updateState("CONNECTING", if (hasStoredSession) "Restoring your WhatsApp session" else "Reconnecting in the background")
            if (ready) {
                evaluate("window.__clawLinkHealth && window.__clawLinkHealth()")
                requestChats()
            } else {
                beginLoad(if (hasStoredSession) "Restoring your WhatsApp session" else "Connecting in the background")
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
            if (view != null && liveRequested && networkAvailable && !conflictHalted) {
                view.onResume()
                val probeGen = generation.current()
                if (ready) {
                    view.evaluateJavascript("window.__clawLinkHealth ? JSON.stringify(window.__clawLinkHealth()) : null") { health ->
                        if (!generation.isCurrent(probeGen) || conflictHalted) return@evaluateJavascript
                        if (health == null || health == "null") {
                            ready = false
                            injectAdapter()
                            return@evaluateJavascript
                        }
                        val parsed = runCatching {
                            val unquoted = if (health.startsWith("\"")) JSONObject("{\"v\":$health}").optString("v") else health
                            JSONObject(unquoted)
                        }.getOrNull()
                        val socketState = parsed?.optString("socketState").orEmpty().uppercase()
                        val lastActivity = parsed?.optLong("lastActivityAt", 0L) ?: 0L
                        val adapterReady = parsed?.optBoolean("ready", false) ?: false
                        if (!adapterReady) {
                            ready = false
                            injectAdapter()
                        } else if (socketState.contains("CONFLICT")) {
                            applySocketState(socketState)
                        } else if (connection == "CONNECTED" && socketState.isNotBlank() && socketState != "CONNECTED" && socketState != "OPEN") {
                            applySocketState(socketState)
                        } else if (connection == "CONNECTED" && lastActivity > 0L && lastActivity == lastObservedHealthEventAt) {
                            staleHealthStrikes += 1
                            if (staleHealthStrikes >= MAX_STALE_HEALTH_STRIKES) {
                                staleHealthStrikes = 0
                                ready = false
                                loadInFlight = false
                                Log.w(TAG, "Stale socket health detected; soft-reloading WhatsApp Web")
                                beginLoad("Refreshing stalled WhatsApp connection")
                            }
                        } else {
                            staleHealthStrikes = 0
                            if (lastActivity > 0L) lastObservedHealthEventAt = lastActivity
                            if (System.currentTimeMillis() - lastSyncAt > 60_000) {
                                requestChats()
                            }
                        }
                    }
                } else if (!loadInFlight) {
                    injectAdapter()
                }
                CookieManager.getInstance().flush()
            }
            scheduleKeepAlive()
        }
    }

    /** Serializes session metadata atomically with primary + backup keys without race conditions. */
    private fun persistSessionMetadata(hasSession: Boolean, lastConnected: Long, conflict: Boolean, sync: Boolean = false) {
        val snapshot = SessionRetentionPolicy.SessionMetadata(
            hasSession = hasSession,
            lastConnectedAt = lastConnected,
            conflictHalted = conflict,
        ).toJsonString()
        val task = Runnable {
            runCatching {
                val previous = prefs.getString("sessionMeta", null)
                val editor = prefs.edit()
                    .putBoolean("hasSession", hasSession)
                    .putLong("lastConnectedAt", lastConnected)
                    .putString("sessionMeta", snapshot)
                if (!previous.isNullOrBlank()) {
                    editor.putString("sessionMetaBackup", previous)
                } else {
                    editor.putString("sessionMetaBackup", snapshot)
                }
                editor.commit()
            }.onFailure { Log.w(TAG, "Failed to persist session metadata: ${it.javaClass.simpleName}") }
        }
        if (sync) {
            runCatching { sessionIo.submit(task).get(2_000L, java.util.concurrent.TimeUnit.MILLISECONDS) }
                .onFailure { task.run() }
        } else {
            sessionIo.execute(task)
        }
    }

    /** Flushes pending session metadata and WebView cookies on service stop/trim without wiping auth state. */
    fun flushSession() {
        main.removeCallbacks(reconnectTask)
        main.removeCallbacks(readyWatchdogTask)
        persistSessionMetadata(hasStoredSession, lastConnectedAtMs, conflictHalted, sync = true)
        runCatching { CookieManager.getInstance().flush() }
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
        if (!ready || chatId.isBlank() || data.isBlank() || data.length > 23_000_000) {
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

    fun downloadMedia(chatId: String, messageId: String): Boolean {
        if (!ready || chatId.isBlank() || messageId.isBlank() || chatId.length > 300 || messageId.length > 400) return false
        evaluate("(function(){return !!(window.__waDownloadMedia && window.__waDownloadMedia(" +
            "${JSONObject.quote(chatId)}, ${JSONObject.quote(messageId)}));})()")
        return true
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
            selectedChatIds = app.store.selectedChatIds(),
        )
        return ReplyPolicy.decide(
            config,
            chatId.endsWith("@g.us"),
            knownChat,
            mentioned,
            app.store.chatMode(chatId),
            isChannel = chatId.endsWith("@newsletter"),
            chatId = chatId,
        )
    }

    private fun parseMessage(raw: JSONObject): IncomingMessage? {
        val idObject = raw.optJSONObject("id")
        val id = idObject?.optString("_serialized")?.ifEmpty { idObject.optString("\$1") }
            ?.ifEmpty { null } ?: raw.optString("id").ifEmpty { return null }
        val chatId = idObject?.optString("remote")?.ifEmpty { null }
            ?: raw.optString("chatId").ifEmpty { return null }
        val fromMe = if (idObject?.has("fromMe") == true) idObject.optBoolean("fromMe") else raw.optBoolean("fromMe")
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
            else -> if (groupMessage) "Group member" else "Unknown contact"
        }
        return IncomingMessage(
            id = id,
            chatId = chatId,
            chatName = ChatNameResolver.safeDisplayName(chatId, raw.optString("chatName")),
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
            put("id", message.id); put("chatId", message.chatId); put("chatName", archiveChatName(message.chatId, message.chatName))
            put("body", message.body); put("sender", message.sender.ifBlank { if (message.fromMe) "Me" else archiveChatName(message.chatId, message.chatName) })
            put("timestamp", message.timestamp); put("fromMe", message.fromMe); put("type", message.type)
            put("kind", when { message.type.contains("channel", true) || message.chatId.endsWith("@newsletter") -> "channel"; message.isGroup -> "group"; else -> "personal" })
        })
        AppEvents.emit("message", JSONObject().put("chatId", message.chatId).put("message", raw))
        val isFresh = message.timestamp <= 0L || message.timestamp >= (startedAtSec - 30) * 1000
        if (!message.fromMe && message.type != "revoked" && isFresh) {
            val attentionText = message.body.ifBlank { raw.optString("mediaDesc") }
            if (attentionText.isNotBlank()) app.attention.inspect(message.id, message.chatId, message.chatName.ifBlank { message.sender }, attentionText, message.isGroup)
            val spoken = when {
                message.type == "sticker" -> raw.optString("mediaDesc").ifBlank { "Sticker received" }
                message.type in MEDIA_TYPES -> raw.optString("mediaDesc").ifBlank {
                    when (message.type) {
                        "image" -> "Photo attachment received"
                        "video" -> "Video attachment received"
                        "ptt" -> "Voice message received"
                        "audio" -> "Audio attachment received"
                        else -> "Media attachment received"
                    }
                }
                else -> message.body
            }
            if (spoken.isNotBlank()) NarrationService.enqueueIncoming(app, JSONObject()
                .put("sender", message.sender.ifBlank { message.chatName })
                .put("text", spoken)
                .put("kind", if (message.type in MEDIA_TYPES || message.type == "sticker") "description" else "incoming")
                .put("id", message.id).put("chatId", message.chatId))
        }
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
            val profileReference = app.store.aiContactContext(message.chatId)
            val systemPrompt = buildString {
                append(buildSystemPrompt(current))
                if (profileReference.isNotBlank()) append("\n\n").append(profileReference)
            }
            when (val result = Llm.complete(current, app.settings.apiKey(), context, systemPrompt)) {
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
            val profileReference = if (kind == "followup" || kind == "reply") app.store.aiContactContext(chatId) else ""
            val replySystemPrompt = buildString {
                append(buildSystemPrompt(settings))
                if (profileReference.isNotBlank()) append("\n\n").append(profileReference)
            }
            val result = when (kind) {
                "summary" -> Llm.complete(
                    settings,
                    app.settings.apiKey(),
                    listOf(LlmMessage("user", transcript)),
                    "Create a concise, evidence-based contact intelligence review for the account owner. Use these exact plain-text section headings: Conversation summary; Topics discussed; Explicit preferences; Decisions and commitments; Open questions and next steps. Under Topics discussed, list only recurring or materially important subjects. Under Explicit preferences, include only preferences the contact directly stated; quote or closely paraphrase the supporting statement when practical, and write 'None clearly stated' when there are none. Never turn guesses, one-off requests, jokes, or the account owner's preferences into contact preferences. Do not infer sensitive personal traits or include sensitive personal information. Distinguish confirmed commitments from possibilities and preserve dates/times as stated. Be concise, neutral and factual. Do not invent names, facts, dates or intentions. Return plain text only.",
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
                    replySystemPrompt,
                )
                else -> Llm.complete(
                    settings,
                    app.settings.apiKey(),
                    listOf(LlmMessage("user", "Conversation so far:\n$transcript\n\nWrite the next reply the owner should send to the latest message. Return only the message text.")),
                    replySystemPrompt,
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

    private fun archiveChatName(chatId: String, fallback: String = ""): String =
        app.store.chatNameForArchive(chatId).ifBlank { ChatNameResolver.safeDisplayName(chatId, fallback) }

    fun askAssistant(text: String, chatId: String, requestId: String, attachmentsJson: String) {
        if (!app.settings.current().aiEnabled) { AppEvents.emit("aiResult", JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "assistant").put("error", "AI is paused globally.")); return }
        val clean = text.trim().take(32_000)
        val attachments = AssistantAttachments.parse(attachmentsJson)
        aiTasks.execute {
            try {
            Log.i("ClawLinkAI", "Assistant request started: requestId=$requestId")
            val settings = app.settings.current()
            if (!settings.aiEnabled) { AppEvents.emit("aiResult", JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "assistant").put("error", "AI is paused globally.")); return@execute }
            val notes = mutableListOf<String>()
            val images = mutableListOf<String>()
            val audioParts = mutableListOf<Pair<AssistantAttachments.Item, String>>()
            val unsupported = mutableListOf<String>()
            val warnings = mutableListOf<String>()
            var prompt = clean
            var oversizedImage = false
            var readableAttachmentCount = 0
            var hasExtractedText = false
            var imagePayloadChars = 0
            val maxImages = 12
            for (item in attachments) {
                val kind = AssistantAttachments.classify(item.mime, item.name)
                when (kind) {
                    AssistantAttachments.Kind.IMAGE -> {
                        val mime = AssistantAttachments.inferMime(item.mime, item.name, kind)
                        val dataUrl = if (item.data.startsWith("data:")) item.data else "data:" + mime + ";base64," + item.data
                        notes.add("Image: " + item.name)
                        val needsConversion = dataUrl.length > Llm.MAX_IMAGE_DATA_URL ||
                            mime in setOf("image/heic", "image/bmp", "image/tiff", "image/gif")
                        val imagePayload = if (needsConversion) {
                            val encoded = if (item.data.startsWith("data:")) item.data.substringAfter(',', "") else item.data
                            val bytes = runCatching { Base64.decode(encoded, Base64.DEFAULT) }.getOrDefault(ByteArray(0))
                            if (bytes.isNotEmpty()) AssistantAttachmentRenderer.normalizeImage(bytes) else null
                        } else dataUrl
                        if (imagePayload == null) {
                            unsupported.add(item.name + " (image format could not be converted)")
                        } else if (imagePayload.length > Llm.MAX_IMAGE_DATA_URL) {
                            oversizedImage = true
                        } else if (images.size < maxImages && imagePayloadChars + imagePayload.length <= 24_000_000) {
                            images.add(imagePayload)
                            imagePayloadChars += imagePayload.length
                            readableAttachmentCount++
                        } else {
                            unsupported.add(item.name + " (image limit reached)")
                        }
                    }
                    AssistantAttachments.Kind.TEXT -> {
                        val encoded = if (item.data.startsWith("data:")) item.data.substringAfter(',', "") else item.data
                        val content = runCatching { String(Base64.decode(encoded, Base64.DEFAULT), Charsets.UTF_8) }.getOrDefault("").take(80_000)
                        if (content.isNotBlank()) {
                            notes.add("File: " + item.name)
                            prompt = (prompt + "\n\nAttached file " + item.name + ":\n" + content).take(120_000)
                            hasExtractedText = true
                            readableAttachmentCount++
                        } else unsupported.add(item.name)
                    }
                    AssistantAttachments.Kind.AUDIO -> {
                        val base64 = if (item.data.startsWith("data:")) item.data.substringAfter(',', "") else item.data
                        notes.add("Audio: " + item.name)
                        audioParts.add(item to base64)
                        readableAttachmentCount++
                    }
                    AssistantAttachments.Kind.DOCUMENT -> {
                        val encoded = if (item.data.startsWith("data:")) item.data.substringAfter(',', "") else item.data
                        val bytes = runCatching { Base64.decode(encoded, Base64.DEFAULT) }.getOrDefault(ByteArray(0))
                        if (bytes.isEmpty()) {
                            unsupported.add(item.name)
                        } else if (AssistantAttachments.extension(item.name) == "pdf") {
                            val pdf = AssistantAttachmentRenderer.renderPdf(app, bytes)
                            val remaining = (maxImages - images.size).coerceAtLeast(0)
                            val selected = mutableListOf<String>()
                            var selectedChars = 0
                            for (pageImage in pdf.images) {
                                if (selected.size >= remaining) break
                                if (imagePayloadChars + selectedChars + pageImage.length <= 24_000_000) {
                                    selected.add(pageImage)
                                    selectedChars += pageImage.length
                                }
                            }
                            if (selected.isEmpty()) {
                                unsupported.add(item.name + " (PDF could not be rendered)")
                            } else {
                                images.addAll(selected)
                                imagePayloadChars += selectedChars
                                readableAttachmentCount++
                                notes.add("PDF: " + item.name + " (" + selected.size + "/" + pdf.pageCount + " pages)")
                                if (pdf.pageCount > selected.size) warnings.add("Only the first " + selected.size + " pages of " + item.name + " were analysed.")
                            }
                        } else {
                            val extracted = AssistantAttachments.extractDocumentText(item.name, bytes).take(80_000)
                            if (extracted.isBlank()) {
                                unsupported.add(item.name + " (no readable text found)")
                            } else {
                                notes.add("Document: " + item.name)
                                prompt = (prompt + "\n\nAttached document " + item.name + ":\n" + extracted).take(120_000)
                                hasExtractedText = true
                                readableAttachmentCount++
                            }
                        }
                    }
                    AssistantAttachments.Kind.VIDEO -> {
                        val encoded = if (item.data.startsWith("data:")) item.data.substringAfter(',', "") else item.data
                        val bytes = runCatching { Base64.decode(encoded, Base64.DEFAULT) }.getOrDefault(ByteArray(0))
                        val frame = if (bytes.isNotEmpty()) AssistantAttachmentRenderer.renderVideoFrame(app, bytes) else null
                        if (frame == null || images.size >= maxImages || imagePayloadChars + frame.length > 24_000_000) {
                            unsupported.add(item.name + " (video preview unavailable)")
                        } else {
                            images.add(frame)
                            imagePayloadChars += frame.length
                            readableAttachmentCount++
                            notes.add("Video: " + item.name + " (first frame only)")
                            warnings.add("Only the first frame of " + item.name + " was analysed; its audio track was not transcribed.")
                        }
                    }
                    AssistantAttachments.Kind.ARCHIVE -> {
                        val encoded = if (item.data.startsWith("data:")) item.data.substringAfter(',', "") else item.data
                        val bytes = runCatching { Base64.decode(encoded, Base64.DEFAULT) }.getOrDefault(ByteArray(0))
                        val extracted = if (bytes.isNotEmpty()) AssistantAttachments.extractDocumentText(item.name, bytes).take(80_000) else ""
                        if (extracted.isBlank()) {
                            unsupported.add(item.name + " (no readable files found)")
                        } else {
                            notes.add("Archive: " + item.name)
                            prompt = (prompt + "\n\nExtracted archive contents from " + item.name + ":\n" + extracted).take(120_000)
                            hasExtractedText = true
                            readableAttachmentCount++
                        }
                    }
                    AssistantAttachments.Kind.OTHER -> unsupported.add(item.name + " (unsupported format)")
                }
            }
            if (unsupported.isNotEmpty()) {
                notes.add("Unreadable: " + unsupported.joinToString(", "))
                prompt = (prompt + "\n\nAttachment processing note: ClawLink could not read the contents of these files: " +
                    unsupported.joinToString(", ") + ". Their contents were not provided to the model.").take(120_000)
            }
            if (warnings.isNotEmpty()) {
                prompt = (prompt + "\n\nAttachment limits: " + warnings.joinToString(" ")).take(120_000)
            }
            val display = (clean.ifBlank {
                when {
                    images.isNotEmpty() || oversizedImage -> "Please analyse the attached image(s), document pages, or video preview."
                    audioParts.isNotEmpty() -> "Please listen to this voice note and respond."
                    else -> "Please review the attached file(s)."
                }
            } + notes.joinToString("") { " [$it]" }).take(32_000)
            // Persist the user's turn before any attachment-specific failure (e.g. transcription)
            // so a failed request does not disappear from history after the next snapshot reload.
            app.store.addAssistant("user", display)
            AppEvents.emit("assistant", JSONObject().put("role", "user").put("body", display))
            if (oversizedImage) {
                AppEvents.emit(
                    "aiResult",
                    JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "assistant")
                        .put("error", "An image attachment is too large. Choose an image under 6 MB."),
                )
                return@execute
            }
            if (attachments.isNotEmpty() && readableAttachmentCount == 0 && clean.isBlank()) {
                AppEvents.emit(
                    "aiResult",
                    JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "assistant")
                        .put("error", "ClawLink could not read these attachment types yet. Try an image, audio file, text file, PDF, DOCX, XLSX, PPTX, RTF, OpenDocument file, EPUB, ZIP, or video preview."),
                )
                return@execute
            }
            for ((item, base64) in audioParts) {
                val kind = AssistantAttachments.Kind.AUDIO
                val mime = AssistantAttachments.inferMime(item.mime, item.name, kind)
                when (val transcribed = Llm.transcribe(settings, app.settings.apiKey(), base64, mime)) {
                    is LlmResult.Success -> {
                        prompt = (prompt + "\n\nTranscript for " + item.name + ":\n" + transcribed.text).take(120_000)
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
            val finalPrompt = when {
                clean.isNotBlank() -> prompt
                hasExtractedText -> "Please read and summarise the attached document content.\n\n" + prompt
                images.isNotEmpty() -> "Please analyse the attached image(s), document pages, or video preview.\n\n" + prompt
                audioParts.isNotEmpty() -> "Please respond helpfully to the attached audio.\n\n" + prompt
                else -> prompt.ifBlank { "Help the user with the attached item." }
            }
            val finalMessages = contextMessages.dropLast(1) + LlmMessage(
                "user",
                finalPrompt,
                imageDataUrls = images,
            )
            val result = if (app.settings.current().aiEnabled) Llm.complete(settings, app.settings.apiKey(), finalMessages, systemPrompt) else LlmResult.Failure("AI was paused before the response completed.", false)
            if (result is LlmResult.Failure) Log.w("ClawLinkAI", "Assistant provider request failed: ${result.message}")
            if (result is LlmResult.Success && app.settings.current().aiEnabled) app.store.addAssistant("assistant", result.text)
            AppEvents.emit("aiResult", aiResultJson(requestId, "", "assistant", result))
            } catch (error: Exception) {
                Log.e("ClawLinkAI", "Assistant request failed before completion", error)
                AppEvents.emit(
                    "aiResult",
                    JSONObject().put("requestId", requestId).put("chatId", "").put("kind", "assistant")
                        .put("error", "Clawlink could not complete that AI request. Check the provider settings and try again."),
                )
            }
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

    private fun applySocketState(rawState: String, fromReady: Boolean = false) {
        val raw = rawState.uppercase()
        if (raw.isBlank()) {
            if (fromReady && connection != "CONNECTED" && !conflictHalted) {
                updateState("CONNECTING", "WhatsApp client ready; checking the connection")
            }
            return
        }
        val now = System.currentTimeMillis()
        if (raw.contains("UNPAIRED") && hasStoredSession && unpairedSinceMs == 0L) {
            unpairedSinceMs = now
        } else if (!raw.contains("UNPAIRED")) {
            unpairedSinceMs = 0L
        }
        val decision = SessionRetentionPolicy.routeSocketState(
            rawState = raw,
            hasStoredSession = hasStoredSession,
            conflictHalted = conflictHalted,
            unpairedSinceMs = unpairedSinceMs,
            nowMs = now,
            attempt = reconnectAttempts,
        )
        when (decision.action) {
            SessionRetentionPolicy.Action.CONNECTED -> {
                hasStoredSession = true
                conflictHalted = false
                unpairedSinceMs = 0L
                reconnectAttempts = 0
                staleHealthStrikes = 0
                lastConnectedAtMs = now
                persistSessionMetadata(hasSession = true, lastConnected = now, conflict = false)
                AppEvents.emit("qr", JSONObject().put("clear", true))
                updateState(decision.uiState, decision.detail)
                CookieManager.getInstance().flush()
                requestChats()
            }
            SessionRetentionPolicy.Action.HALT_CONFLICT -> {
                conflictHalted = true
                main.removeCallbacks(reconnectTask)
                main.removeCallbacks(readyWatchdogTask)
                persistSessionMetadata(hasStoredSession, lastConnectedAtMs, conflict = true)
                updateState(decision.uiState, decision.detail)
            }
            SessionRetentionPolicy.Action.CONFIRMED_LOGOUT -> {
                hasStoredSession = false
                unpairedSinceMs = 0L
                conflictHalted = false
                main.removeCallbacks(reconnectTask)
                persistSessionMetadata(hasSession = false, lastConnected = 0L, conflict = false)
                updateState(decision.uiState, decision.detail)
            }
            SessionRetentionPolicy.Action.WAIT_UNPAIRED_GRACE -> {
                updateState(decision.uiState, decision.detail)
                val token = generation.current()
                main.postDelayed({
                    if (generation.isCurrent(token) && unpairedSinceMs > 0L && hasStoredSession) {
                        applySocketState("UNPAIRED")
                    }
                }, decision.delayMs)
            }
            SessionRetentionPolicy.Action.FAST_RESTART -> {
                updateState(decision.uiState, decision.detail)
                scheduleReconnect(overrideDelayMs = decision.delayMs)
            }
            SessionRetentionPolicy.Action.RETRY_BACKOFF -> {
                updateState(decision.uiState, decision.detail)
                scheduleReconnect(overrideDelayMs = decision.delayMs)
            }
            SessionRetentionPolicy.Action.CONNECTING -> {
                updateState(decision.uiState, decision.detail)
            }
        }
    }

    private fun updateState(state: String, description: String) {
        val changed = connection != state || detail != description
        connection = state
        detail = description
        if (state == "CONNECTED") {
            lastConnectedAtMs = System.currentTimeMillis()
            persistSessionMetadata(hasStoredSession, lastConnectedAtMs, conflictHalted)
        }
        if (changed) AppEvents.emit("state", stateJson())
    }

    fun stateJson(): JSONObject = JSONObject()
        .put("connection", connection)
        .put("detail", detail)
        .put("networkAvailable", networkAvailable)
        .put("hasSession", hasStoredSession)
        .put("conflictHalted", conflictHalted)
        .put("lastConnectedAt", lastConnectedAtMs)
        .put("engineStartedAt", startedAtSec * 1000)

    fun logout() {
        main.post {
            generation.next()
            main.removeCallbacks(reconnectTask)
            main.removeCallbacks(readyWatchdogTask)
            phonePairingRetry?.let { main.removeCallbacks(it) }
            phonePairingRetry = null
            ready = false
            loadInFlight = false
            conflictHalted = false
            unpairedSinceMs = 0L
            reconnectAttempts = 0
            pending.clear()
            hasStoredSession = false
            lastConnectedAtMs = 0L
            persistSessionMetadata(hasSession = false, lastConnected = 0L, conflict = false, sync = true)
            updateState("LOGGED_OUT", "Scan the QR code to link WhatsApp")
            AppEvents.emit("qr", JSONObject().put("clear", true))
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
            val token = generation.current()
            main.post {
                if (!generation.isCurrent(token)) return@post
                ready = true
                loadInFlight = false
                main.removeCallbacks(readyWatchdogTask)
                val socketState = runCatching { JSONObject(json).optString("state") }.getOrDefault("")
                applySocketState(socketState, fromReady = true)
                requestChats()
                runScheduled()
            }
        }

        @JavascriptInterface
        fun onState(json: String) {
            val token = generation.current()
            val raw = runCatching { JSONObject(json).optString("state") }.getOrDefault("")
            main.post {
                if (!generation.isCurrent(token)) return@post
                applySocketState(raw)
            }
        }

        @JavascriptInterface
        fun onPairingCode(json: String) {
            if (json.length > 256) return
            val code = runCatching { JSONObject(json).optString("code") }.getOrDefault("")
                .replace(Regex("[^A-Za-z0-9]"), "").uppercase()
            if (!Regex("^[A-Z0-9]{8}$").matches(code)) return
            AppEvents.emit("phone_pairing", JSONObject().put("status", "CODE_READY").put("code", code))
        }

        @JavascriptInterface
        fun onPairingStatus(json: String) {
            if (json.length > 1000) return
            val payload = runCatching { JSONObject(json) }.getOrNull() ?: return
            val status = payload.optString("status")
            if (status !in setOf("STARTING", "OPENING_NUMBER_FORM", "ENTERING_NUMBER", "WAITING_FOR_CODE", "WAITING_FOR_NETWORK", "CODE_READY", "CANCELLED", "ERROR")) return
            AppEvents.emit("phone_pairing", JSONObject().put("status", status).put("detail", payload.optString("detail").take(300)))
        }

        @JavascriptInterface
        fun onQr(json: String) {
            if (json.length > 260_000) return
            val data = runCatching { JSONObject(json).optString("data") }.getOrDefault("")
            if (!data.startsWith("data:image/png;base64,") || data.length > 250_000) return
            // QR codes are short-lived pairing tokens. Keep them in memory only;
            // do not persist or log their contents.
            AppEvents.emit("qr", JSONObject().put("data", data))
        }

        private fun applySocketState(rawState: String, fromReady: Boolean = false) {
            this@WhatsAppEngine.applySocketState(rawState, fromReady)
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
        fun onMediaError(json: String) {
            if (json.length > 4_000) return
            val payload = runCatching { JSONObject(json) }.getOrNull() ?: return
            val chatId = payload.optString("chatId").take(300)
            val messageId = payload.optString("messageId").take(400)
            val error = payload.optString("error").take(240).ifBlank { "Could not download this attachment." }
            AppEvents.emit("mediaError", JSONObject().put("chatId", chatId).put("messageId", messageId).put("error", error))
        }

        @JavascriptInterface
        fun onMediaData(json: String) {
            if (json.length > 84_000_000) return
            ingest.execute {
                try {
                    val payload = JSONObject(json)
                    val messageId = payload.optString("messageId")
                    val data = payload.optString("data")
                    if (messageId.isBlank() || messageId.length > 400 || data.isBlank() || data.length > 82_000_000) return@execute
                    val bytes = Base64.decode(data, Base64.DEFAULT)
                    if (bytes.isEmpty() || bytes.size > 61 * 1024 * 1024) return@execute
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
                        put("id", message.id); put("chatId", message.chatId); put("chatName", archiveChatName(message.chatId, message.chatName))
                        put("body", message.body); put("sender", message.sender.ifBlank { if (message.fromMe) "Me" else archiveChatName(message.chatId, message.chatName) })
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
                put("id", id); put("chatId", send.chatId); put("chatName", archiveChatName(send.chatId))
                put("body", send.text); put("sender", "Me"); put("timestamp", ts); put("fromMe", true); put("type", send.type)
                put("kind", when { send.chatId.endsWith("@newsletter") -> "channel"; send.chatId.endsWith("@g.us") -> "group"; else -> "personal" })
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
        private const val KEEP_ALIVE_MS = 45_000L
        private const val READY_TIMEOUT_MS = 45_000L
        private const val MAX_STALE_HEALTH_STRIKES = 6
        private const val CHAT_SYNC_MIN_INTERVAL_MS = 15_000L
        const val FILE_REQUEST = 4101
        private val MEDIA_TYPES = setOf("image", "video", "ptt", "audio", "document", "sticker")
    }
}
