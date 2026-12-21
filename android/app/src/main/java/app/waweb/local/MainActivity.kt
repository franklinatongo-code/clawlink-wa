package app.waweb.local

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.BitmapFactory
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.WebChromeClient
import android.webkit.PermissionRequest
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.ValueCallback
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream

class MainActivity : Activity(), AppBridge.Host {
    private val app by lazy { application as ClawLinkApplication }
    private lateinit var appView: WebView
    private lateinit var rootFrame: FrameLayout
    private lateinit var liveShell: LinearLayout
    private lateinit var liveContainer: FrameLayout
    private lateinit var liveStatus: TextView
    private var showingLive = false
    private var chatWallpaperActive = false
    private var chatWallpaperAsset = ""
    private var darkSystemBarIcons = false
    private var statusInsetDp = 0
    private var navInsetDp = 0
    private var keyboardInsetDp = 0
    private var appFileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var pendingExportContent: String? = null
    private var pendingSharePayload: String? = null

    private val listener = AppEventListener { type, payload ->
        if (!::appView.isInitialized) return@AppEventListener
        if (type == "state" && ::liveStatus.isInitialized) {
            liveStatus.text = payload.optString("detail")
        }
        if (type == "settings") {
            val settings = app.settings.current()
            if (settings.backgroundSync) runCatching { SessionService.start(this) }
            else SessionService.stop(this)
        }
        val script = "window.ClawLinkApp && window.ClawLinkApp.onNativeEvent(" +
            "${JSONObject.quote(type)}, ${payload})"
        appView.evaluateJavascript(script, null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        darkSystemBarIcons = initialDarkIcons()
        // Draw the WebView behind both system bars so the active screen's real
        // background (including chat wallpaper) continues underneath them.
        configureSystemBars()
        val root = FrameLayout(this).apply {
            setBackgroundColor(if (darkSystemBarIcons) Color.rgb(244, 246, 250) else Color.rgb(11, 11, 13))
        }
        rootFrame = root
        // Publish measured system/IME insets to the web UI. The listener runs on
        // every inset change (rotation, keyboard, gesture/3-button navigation).
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val density = resources.displayMetrics.density.coerceAtLeast(1f)
            statusInsetDp = Math.round(bars.top / density)
            navInsetDp = Math.round(bars.bottom / density)
            keyboardInsetDp = Math.max(0, Math.round((ime.bottom - bars.bottom) / density))
            applyInsetsToWeb()
            insets
        }
        setContentView(root)
        buildLiveShell(root)
        buildAppView(root)
        ViewCompat.requestApplyInsets(root)
        app.engine.attach(liveContainer, this)
        app.engine.start()
        if (app.settings.current().backgroundSync) runCatching { SessionService.start(this) }
        requestNotificationPermission()
        handleShareIntent(intent)
        openAttentionTarget(intent)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleShareIntent(intent)
        openAttentionTarget(intent)
    }

    private fun handleShareIntent(source: Intent?) {
        if (source == null || source.action !in setOf(Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE)) return
        val uri = source.getParcelableExtra<Uri>(Intent.EXTRA_STREAM) ?: source.clipData?.getItemAt(0)?.uri ?: return
        runCatching {
            val mime = contentResolver.getType(uri) ?: source.type ?: "application/octet-stream"
            val name = contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0) else null
            } ?: "Shared file"
            val bytes = contentResolver.openInputStream(uri)?.use { input ->
                val out = java.io.ByteArrayOutputStream()
                val buffer = ByteArray(8192); var total = 0
                while (true) { val count = input.read(buffer); if (count < 0) break; total += count; require(total <= 16 * 1024 * 1024); out.write(buffer, 0, count) }
                out.toByteArray()
            } ?: return
            val payload = JSONObject().put("name", name).put("mime", mime)
                .put("data", "data:$mime;base64," + android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP))
            pendingSharePayload = payload.toString()
            if (::appView.isInitialized) deliverPendingShare()
        }
    }

    private fun deliverPendingShare() {
        val payload = pendingSharePayload ?: return
        if (!::appView.isInitialized) return
        appView.postDelayed({
            appView.evaluateJavascript("window.ClawLinkApp && window.ClawLinkApp.receiveShare($payload);", null)
            pendingSharePayload = null
        }, 650)
    }

    private fun openAttentionTarget(source: Intent?) {
        val chatId = source?.getStringExtra("attention_chat_id")?.takeIf { it.isNotBlank() } ?: return
        if (!::appView.isInitialized) return
        appView.postDelayed({
            if (::appView.isInitialized) appView.evaluateJavascript(
                "window.ClawLinkApp && window.ClawLinkApp.openChatFromNotification(${JSONObject.quote(chatId)});", null,
            )
        }, 900)
    }

    private fun initialDarkIcons(): Boolean {
        return when (app.settings.current().theme.uppercase()) {
            "LIGHT" -> true
            "DARK" -> false
            else -> (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) !=
                android.content.res.Configuration.UI_MODE_NIGHT_YES
        }
    }

    private fun applyInsetsToWeb() {
        if (!::appView.isInitialized) return
        appView.post {
            if (!::appView.isInitialized) return@post
            appView.evaluateJavascript(
                "window.ClawLinkApp && window.ClawLinkApp.setSystemInsets($statusInsetDp, $navInsetDp, $keyboardInsetDp);",
                null,
            )
        }
    }

    private fun configureSystemBars() {
        // Edge-to-edge: the WebView owns the whole window, system bars are
        // transparent overlays, and the web UI applies measured safe-area insets.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val backdrop = if (darkSystemBarIcons) Color.rgb(244, 246, 250) else Color.rgb(11, 11, 13)
        window.setBackgroundDrawable(ColorDrawable(backdrop))
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.navigationBarDividerColor = Color.TRANSPARENT
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = darkSystemBarIcons
            isAppearanceLightNavigationBars = darkSystemBarIcons
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun buildLiveShell(root: FrameLayout) {
        liveShell = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.WHITE)
            visibility = View.INVISIBLE
        }
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(6), dp(4), dp(6), dp(4))
            setBackgroundColor(Color.rgb(16, 35, 29))
            minimumHeight = dp(64)
        }
        val back = iconButton(R.drawable.ic_arrow_back, "Back to ClawLink") { showApp() }
        val titleBlock = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), 0, dp(10), 0)
        }
        titleBlock.addView(TextView(this).apply {
            text = "ClawLink connection"
            setTextColor(Color.WHITE)
            textSize = 18f
            typeface = android.graphics.Typeface.DEFAULT_BOLD
        })
        liveStatus = TextView(this).apply {
            text = "Restoring your session"
            setTextColor(Color.rgb(185, 208, 199))
            textSize = 12f
            maxLines = 1
        }
        titleBlock.addView(liveStatus)
        header.addView(back, LinearLayout.LayoutParams(dp(48), dp(48)))
        header.addView(titleBlock, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        header.addView(iconButton(R.drawable.ic_refresh, "Refresh connection") { app.engine.reconnect() }, LinearLayout.LayoutParams(dp(48), dp(48)))
        liveContainer = FrameLayout(this)
        liveShell.addView(header, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64)))
        liveShell.addView(liveContainer, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(liveShell, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }

    private fun iconButton(icon: Int, description: String, action: () -> Unit): ImageButton =
        ImageButton(this).apply {
            setImageResource(icon)
            contentDescription = description
            setColorFilter(Color.WHITE)
            val value = TypedValue()
            theme.resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, value, true)
            setBackgroundResource(value.resourceId)
            setOnClickListener { action() }
        }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildAppView(root: FrameLayout) {
        appView = WebView(this)
        appView.setBackgroundColor(Color.TRANSPARENT)
        appView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = false
        }
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/media/", MediaPathHandler())
            .build()
        appView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? =
                request?.url?.let(loader::shouldInterceptRequest)

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return true
                if (uri.scheme == "https" && uri.host == "appassets.androidplatform.net") return false
                if (uri.scheme in setOf("http", "https")) openExternal(uri)
                return true
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                applyInsetsToWeb()
                deliverPendingShare()
            }
        }
        appView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(message: ConsoleMessage?): Boolean = BuildConfig.DEBUG

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val wantsAudio = request.resources?.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) == true
                if (!wantsAudio) { request.deny(); return }
                if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                } else {
                    pendingWebPermissionRequest?.deny()
                    pendingWebPermissionRequest = request
                    requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO), 3302)
                }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest?) {
                if (pendingWebPermissionRequest == request) pendingWebPermissionRequest = null
            }

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?,
            ): Boolean {
                appFileCallback?.onReceiveValue(null)
                appFileCallback = callback
                return try {
                    startActivityForResult(params!!.createIntent(), APP_FILE_REQUEST)
                    true
                } catch (_: Exception) {
                    appFileCallback?.onReceiveValue(null)
                    appFileCallback = null
                    false
                }
            }
        }
        appView.addJavascriptInterface(AppBridge(app, this), "ClawLink")
        root.addView(appView, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        appView.loadUrl("https://appassets.androidplatform.net/assets/app/index.html")
    }

    /** Serves downloaded WhatsApp attachments from app-private storage without
        exposing filesystem paths to web content. Only flat file names are allowed. */
    private inner class MediaPathHandler : WebViewAssetLoader.PathHandler {
        override fun handle(path: String): WebResourceResponse? {
            val name = path.trimStart('/').substringBefore('?').substringBefore('#')
            if (name.isBlank() || name.length > 160 || name.contains('/') || name.contains('\\') || name.contains("..")) return null
            val file = File(File(filesDir, "clawlink-media"), name)
            if (!file.isFile || file.length() <= 0L) return null
            val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.extension.lowercase()) ?: "application/octet-stream"
            return try {
                WebResourceResponse(
                    mime,
                    null,
                    200,
                    "OK",
                    mapOf(
                        "Cache-Control" to "private, max-age=86400",
                        "Access-Control-Allow-Origin" to "https://appassets.androidplatform.net",
                    ),
                    FileInputStream(file),
                )
            } catch (_: Exception) {
                null
            }
        }
    }

    private fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {}
    }

    override fun createExportFile(filename: String, mimeType: String, content: String) {
        runOnUiThread {
            pendingExportContent = content
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = mimeType
                putExtra(Intent.EXTRA_TITLE, filename)
            }
            try { startActivityForResult(intent, EXPORT_FILE_REQUEST) }
            catch (_: ActivityNotFoundException) {
                pendingExportContent = null
                AppEvents.emit("exportResult", JSONObject().put("ok", false).put("message", "No file-save provider is available on this device."))
            }
        }
    }

    override fun chooseArchiveFolder() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
        startActivityForResult(intent, ARCHIVE_FOLDER_REQUEST)
    }

    override fun showWhatsApp(chatId: String) {
        // Legacy bridge entry point. Keep the raw WhatsApp Web surface hidden;
        // all user-facing navigation and messaging remain inside ClawLink.
        showingLive = false
        app.engine.requestLive()
        showApp()
        if (chatId.isNotBlank()) app.engine.openChat(chatId)
    }

    override fun showApp() {
        showingLive = false
        liveShell.visibility = View.INVISIBLE
        appView.visibility = View.VISIBLE
        appView.onResume()
        AppEvents.emit("chats", JSONObject())
    }

    override fun setChatWallpaper(file: String) {
        chatWallpaperAsset = file.trim()
        chatWallpaperActive = chatWallpaperAsset.isNotBlank()
    }

    override fun setBarIcons(darkIcons: Boolean) {
        if (darkSystemBarIcons == darkIcons) return
        darkSystemBarIcons = darkIcons
        runOnUiThread {
            val backdrop = if (darkSystemBarIcons) Color.rgb(244, 246, 250) else Color.rgb(11, 11, 13)
            window.setBackgroundDrawable(ColorDrawable(backdrop))
            if (::rootFrame.isInitialized) rootFrame.setBackgroundColor(backdrop)
            WindowInsetsControllerCompat(window, window.decorView).apply {
                isAppearanceLightStatusBars = darkSystemBarIcons
                isAppearanceLightNavigationBars = darkSystemBarIcons
            }
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (::appView.isInitialized) {
            appView.evaluateJavascript(
                "window.ClawLinkApp && window.ClawLinkApp.refreshAppearance && window.ClawLinkApp.refreshAppearance()",
                null,
            )
        }
        if (::rootFrame.isInitialized) rootFrame.requestApplyInsets()
    }

    override fun onResume() {
        super.onResume()
        configureSystemBars()
        if (::rootFrame.isInitialized) rootFrame.requestApplyInsets()
        if (::appView.isInitialized && !showingLive) {
            appView.onResume()
            appView.evaluateJavascript("window.ClawLinkApp && window.ClawLinkApp.setUsageActive(true)", null)
        }
        if (::appView.isInitialized) AppEvents.add(listener)
    }

    override fun onPause() {
        AppEvents.remove(listener)
        if (::appView.isInitialized) {
            appView.evaluateJavascript("window.ClawLinkApp && window.ClawLinkApp.setUsageActive(false)", null)
            appView.onPause()
        }
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onDestroy() {
        AppEvents.remove(listener)
        if (::appView.isInitialized) {
            appView.removeJavascriptInterface("ClawLink")
            appView.destroy()
        }
        app.engine.detach()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (showingLive) {
            showApp()
            return
        }
        if (!::appView.isInitialized) {
            super.onBackPressed()
            return
        }
        appView.evaluateJavascript("window.ClawLinkApp ? window.ClawLinkApp.handleBack() : false") { handled ->
            if (handled != "true") super.onBackPressed()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == WhatsAppEngine.FILE_REQUEST) {
            app.engine.handleFileChooser(resultCode, data)
        } else if (requestCode == APP_FILE_REQUEST) {
            val callback = appFileCallback
            appFileCallback = null
            callback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
        } else if (requestCode == EXPORT_FILE_REQUEST) {
            val content = pendingExportContent
            pendingExportContent = null
            if (resultCode == Activity.RESULT_OK && data?.data != null && content != null) {
                val saved = runCatching {
                    contentResolver.openOutputStream(data.data!!, "w")!!.bufferedWriter(Charsets.UTF_8).use { it.write(content) }
                }.isSuccess
                AppEvents.emit("exportResult", JSONObject().put("ok", saved).put("message", if (saved) "Export saved successfully." else "The export could not be written to that location."))
            } else {
                AppEvents.emit("exportResult", JSONObject().put("ok", false).put("cancelled", true).put("message", "Export cancelled."))
            }
        } else if (requestCode == ARCHIVE_FOLDER_REQUEST && resultCode == Activity.RESULT_OK) {
            val uri = data?.data
            if (uri != null) {
                contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                app.settings.update(org.json.JSONObject().put("localArchiveUri", uri.toString()))
                app.archive.destinationChanged()
                appView.evaluateJavascript("window.ClawLinkApp && window.ClawLinkApp.onNativeEvent(\"archiveStatus\", ${app.archive.statusJson()})", null)
            }
        } else {
            super.onActivityResult(requestCode, resultCode, data)
        }
    }

    private companion object {
        const val APP_FILE_REQUEST = 4102
        const val ARCHIVE_FOLDER_REQUEST = 4103
        const val EXPORT_FILE_REQUEST = 4104
    }

    @Deprecated("Deprecated in Java")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 3302) {
            val request = pendingWebPermissionRequest
            pendingWebPermissionRequest = null
            if (grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED && request != null) {
                request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
            } else {
                request?.deny()
            }
        }
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 3301)
        }
    }
}
