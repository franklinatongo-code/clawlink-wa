package app.waweb.local

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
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
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

class MainActivity : Activity(), AppBridge.Host {
    private val app by lazy { application as ClawLinkApplication }
    private lateinit var appView: WebView
    private lateinit var rootFrame: FrameLayout
    private lateinit var liveShell: LinearLayout
    private lateinit var liveContainer: FrameLayout
    private lateinit var liveStatus: TextView
    private var showingLive = false
    private var appFileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null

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
        // Let the conversation wallpaper continue behind the entire Android
        // status bar. The WebView paints one continuous background edge-to-edge.
        window.statusBarColor = Color.TRANSPARENT
        // Keep Android's system navigation area transparent. The app/WebView
        // content behind it provides the visible background during a chat.
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }
        window.decorView.systemUiVisibility = (window.decorView.systemUiVisibility or
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE) and
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv() and
            View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv()
        val root = FrameLayout(this).apply {
            // Keep the system navigation area transparent so the WebView wallpaper
            // can continue underneath Android's navigation buttons.
            setBackgroundColor(Color.TRANSPARENT)
        }
        // Safe-area spacing is applied in the web UI on non-chat pages.
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val top = (bars.top / resources.displayMetrics.density).toInt()
            val bottom = (bars.bottom / resources.displayMetrics.density).toInt()
            if (::appView.isInitialized) {
                appView.post {
                    appView.evaluateJavascript(
                        "document.documentElement.style.setProperty('--android-status-inset', '${top}px');" +
                            "document.documentElement.style.setProperty('--android-nav-inset', '${bottom}px');",
                        null,
                    )
                }
            }
            insets
        }
        ViewCompat.requestApplyInsets(root)
        setContentView(root)
        buildLiveShell(root)
        buildAppView(root)
        app.engine.attach(liveContainer, this)
        app.engine.start()
        if (app.settings.current().backgroundSync) runCatching { SessionService.start(this) }
        requestNotificationPermission()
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
            text = "WhatsApp Web"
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
        header.addView(iconButton(R.drawable.ic_refresh, "Reload WhatsApp") { app.engine.reconnect() }, LinearLayout.LayoutParams(dp(48), dp(48)))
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

    private fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {}
    }

    override fun chooseArchiveFolder() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
        startActivityForResult(intent, ARCHIVE_FOLDER_REQUEST)
    }

    override fun showWhatsApp(chatId: String) {
        showingLive = true
        appView.visibility = View.GONE
        appView.onPause()
        liveShell.visibility = View.VISIBLE
        liveStatus.text = app.engine.stateJson().optString("detail")
        app.engine.attach(liveContainer, this)
        if (chatId.isNotBlank()) liveContainer.postDelayed({ app.engine.openChat(chatId) }, 500)
    }

    override fun showApp() {
        showingLive = false
        liveShell.visibility = View.INVISIBLE
        appView.visibility = View.VISIBLE
        appView.onResume()
        AppEvents.emit("chats", JSONObject())
    }

    override fun setChatWallpaper(file: String) {
        // Keep both Android system bars transparent so the app's shared chat
        // wallpaper is continuous behind the status and navigation areas.
        runOnUiThread {
            window.statusBarColor = Color.TRANSPARENT
            window.navigationBarColor = Color.TRANSPARENT
        }
    }

    override fun onResume() {
        super.onResume()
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
        } else if (requestCode == ARCHIVE_FOLDER_REQUEST && resultCode == Activity.RESULT_OK) {
            val uri = data?.data
            if (uri != null) {
                contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                app.settings.update(org.json.JSONObject().put("localArchiveUri", uri.toString()))
                app.archive.flush()
                appView.evaluateJavascript("window.ClawLinkApp && window.ClawLinkApp.onNativeEvent(\"archiveStatus\", ${app.archive.statusJson()})", null)
            }
        } else {
            super.onActivityResult(requestCode, resultCode, data)
        }
    }

    private companion object {
        const val APP_FILE_REQUEST = 4102
        const val ARCHIVE_FOLDER_REQUEST = 4103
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
