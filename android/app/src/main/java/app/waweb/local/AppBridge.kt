package app.waweb.local

import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

class AppBridge(
    private val app: ClawLinkApplication,
    private val host: Host,
) {
    interface Host {
    fun chooseArchiveFolder()
        fun createExportFile(filename: String, mimeType: String, content: String)
        fun showWhatsApp(chatId: String)
        fun showApp()
        fun setChatWallpaper(file: String)
        fun setBarIcons(darkIcons: Boolean)
    }

    private val main = Handler(Looper.getMainLooper())
    private val wallpaperFile = File(app.filesDir, "chat-wallpaper.jpg")

    @JavascriptInterface
    fun getSnapshot(): String = JSONObject()
        .put("version", BuildConfig.VERSION_NAME)
        .put("state", app.engine.stateJson())
        .put("settings", app.settings.publicJson())
        .put("chats", app.store.chatsJson())
        .put("stats", app.store.statsJson())
        .put("assistant", app.store.assistantJson())
        .put("scheduled", app.store.scheduledJson())
        .put("quickReplies", app.store.quickRepliesJson())
        .put("rules", app.store.rulesJson())
        .toString()

    @JavascriptInterface
    fun getExportMessages(chatId: String): String {
        if (chatId.isBlank() || chatId.length > 300) return "[]"
        return app.store.messagesJson(chatId, limit = -1).toString()
    }

    @JavascriptInterface
    fun saveExportFile(filename: String, mimeType: String, content: String): Boolean {
        if (filename.isBlank() || filename.length > 180 || content.length > 80_000_000) return false
        val safeName = filename.replace(Regex("[^a-zA-Z0-9._-]"), "_").take(140).ifBlank { "clawlink-export" }
        val safeMime = if (mimeType in listOf("text/plain", "application/json", "text/csv")) mimeType else "application/octet-stream"
        main.post { host.createExportFile(safeName, safeMime, content) }
        return true
    }

    @JavascriptInterface
    fun getMessages(chatId: String): String {
        if (chatId.length > 300) return "[]"
        app.store.markRead(chatId)
        app.engine.requestMessages(chatId)
        app.engine.markChatSeen(chatId)
        return app.store.messagesJson(chatId).toString()
    }

    @JavascriptInterface
    fun openMedia(url: String): Boolean {
        val prefix = "https://appassets.androidplatform.net/media/"
        if (!url.startsWith(prefix)) return false
        val name = url.removePrefix(prefix).substringBefore('?').substringBefore('#')
        if (name.isBlank() || name.length > 160 || name.contains('/') || name.contains('\\') || name.contains("..")) return false
        val file = File(File(app.filesDir, "clawlink-media"), name)
        if (!file.isFile) return false
        return try {
            val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.extension.lowercase()) ?: "*/*"
            val uri: Uri = FileProvider.getUriForFile(app, BuildConfig.APPLICATION_ID + ".fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, mime)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            app.startActivity(Intent.createChooser(intent, "Open attachment").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun saveSettings(json: String): String = try {
        if (json.length > 100_000) throw IllegalArgumentException("Settings payload too large")
        val patch = JSONObject(json)
        val before = app.settings.current()
        val updated = app.settings.update(patch)
        if ((!before.localArchiveEnabled && updated.localArchiveEnabled && updated.localArchiveUri.isNotBlank()) || (!before.obsidianEnabled && updated.obsidianEnabled)) Thread { app.archive.backfill() }.start()
        if (updated.archiveIntervalSec != before.archiveIntervalSec) app.archive.reschedule()
        main.post {
            if (updated.backgroundSync) SessionService.start(app) else SessionService.stop(app)
        }
        AppEvents.emit("settings", app.settings.publicJson())
        JSONObject().put("ok", true).put("settings", app.settings.publicJson()).toString()
    } catch (_: Exception) {
        JSONObject().put("ok", false).put("error", "These settings could not be saved.").toString()
    }


    @JavascriptInterface
    fun chooseArchiveFolder() { host.chooseArchiveFolder() }

    @JavascriptInterface
    fun testObsidian(baseUrl: String, apiKey: String, vaultPath: String): String = app.archive.testObsidian(baseUrl, apiKey, vaultPath)

    @JavascriptInterface
    fun getArchiveStatus(): String = app.archive.statusJson().toString()

    @JavascriptInterface
    fun getWallpaper(): String = try {
        if (!wallpaperFile.exists() || wallpaperFile.length() == 0L) ""
        else {
            val bytes = wallpaperFile.readBytes()
            val mime = when {
                bytes.size >= 8 && bytes.copyOfRange(0, 8).contentEquals(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)) -> "image/png"
                bytes.size >= 12 && String(bytes, 0, 4) == "RIFF" && String(bytes, 8, 4) == "WEBP" -> "image/webp"
                bytes.size >= 3 && bytes[0] == 0xFF.toByte() && bytes[1] == 0xD8.toByte() && bytes[2] == 0xFF.toByte() -> "image/jpeg"
                else -> "image/jpeg"
            }
            "data:$mime;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
        }
    } catch (_: Exception) {
        ""
    }

    @JavascriptInterface
    fun saveWallpaper(dataUrl: String): String = try {
        val prefix = "data:image/"
        if (!dataUrl.startsWith(prefix) || dataUrl.length > 5_000_000) {
            JSONObject().put("ok", false).put("error", "Choose an image under 3 MB.").toString()
        } else {
            val comma = dataUrl.indexOf(',')
            if (comma < 0) throw IllegalArgumentException("Bad image")
            val raw = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT)
            if (raw.isEmpty() || raw.size > 3_500_000) {
                JSONObject().put("ok", false).put("error", "That image is too large.").toString()
            } else {
                wallpaperFile.writeBytes(raw)
                val updated = app.settings.update(JSONObject().put("wallpaper", "custom"))
                AppEvents.emit("settings", app.settings.publicJson())
                JSONObject().put("ok", true).put("settings", updated.toJson()).toString()
            }
        }
    } catch (_: Exception) {
        JSONObject().put("ok", false).put("error", "That image could not be saved.").toString()
    }

    @JavascriptInterface
    fun removeWallpaper(): String = try {
        if (wallpaperFile.exists()) wallpaperFile.delete()
        val updated = app.settings.update(JSONObject().put("wallpaper", ""))
        AppEvents.emit("settings", app.settings.publicJson())
        JSONObject().put("ok", true).put("settings", updated.toJson()).toString()
    } catch (_: Exception) {
        JSONObject().put("ok", false).put("error", "The wallpaper could not be removed.").toString()
    }

    @JavascriptInterface
    fun setChatMode(chatId: String, mode: String): Boolean {
        if (chatId.isBlank() || chatId.length > 300) return false
        app.store.setChatMode(chatId, mode)
        AppEvents.emit("chats", JSONObject().put("chatId", chatId))
        return true
    }

    @JavascriptInterface
    fun setChatPrompt(chatId: String, prompt: String): Boolean {
        if (chatId.isBlank() || chatId.length > 300 || prompt.length > 4_000) return false
        app.store.setChatPrompt(chatId, prompt)
        AppEvents.emit("chats", JSONObject().put("chatId", chatId))
        return true
    }

    @JavascriptInterface
    fun updateChatMeta(chatId: String, json: String): Boolean {
        if (chatId.isBlank() || chatId.length > 300 || json.length > 12_000) return false
        return try {
            app.store.updateChatMeta(chatId, JSONObject(json))
            AppEvents.emit("chats", JSONObject().put("chatId", chatId))
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    @JvmOverloads
    fun sendMessage(chatId: String, text: String, quotedId: String? = null): String {
        if (chatId.length > 300 || text.length > 12_000) {
            return JSONObject().put("error", "Message is too long.").toString()
        }
        val quote = quotedId?.takeIf { it.isNotBlank() && it.length <= 300 }
        val requestId = app.engine.sendText(chatId, text, quotedId = quote)
        return if (requestId == null) {
            JSONObject().put("error", "WhatsApp is not ready to send yet.").toString()
        } else {
            JSONObject().put("requestId", requestId).toString()
        }
    }

    @JavascriptInterface
    fun sendMedia(chatId: String, dataUrl: String, filename: String, caption: String, asVoice: Boolean, asSticker: Boolean): String {
        if (chatId.isBlank() || chatId.length > 300 || dataUrl.length > 22_000_000) {
            return JSONObject().put("error", "Choose a file smaller than 16 MB.").toString()
        }
        val comma = dataUrl.indexOf(',')
        if (!dataUrl.startsWith("data:") || comma < 0 || !dataUrl.substring(0, comma).contains(";base64")) {
            return JSONObject().put("error", "That file could not be read.").toString()
        }
        val mime = dataUrl.substring(5, dataUrl.indexOf(';')).take(120)
        val data = dataUrl.substring(comma + 1)
        val requestId = app.engine.sendMedia(chatId, data, mime, filename.take(240), caption.take(4000), asVoice, asSticker)
        return if (requestId == null) JSONObject().put("error", "WhatsApp is not ready to send this file.").toString()
        else JSONObject().put("requestId", requestId).toString()
    }

    @JavascriptInterface
    fun generate(chatId: String, kind: String, requestId: String) {
        if (chatId.isBlank() || chatId.length > 300) return
        val safeKind = when (kind) {
            "summary", "translate", "followup" -> kind
            else -> "draft"
        }
        app.engine.generate(chatId, safeKind, requestId.ifBlank { UUID.randomUUID().toString() })
    }

    @JavascriptInterface
    fun translateText(text: String, language: String, requestId: String): Boolean {
        if (text.isBlank() || text.length > 8_000) return false
        app.engine.translateText(text, language, requestId.ifBlank { UUID.randomUUID().toString() })
        return true
    }

    @JavascriptInterface
    fun askAssistant(text: String, chatId: String, requestId: String, attachmentsJson: String) {
        if (text.length > 32_000 || attachmentsJson.length > 30_000_000) return
        if (text.isBlank() && (attachmentsJson.isBlank() || attachmentsJson == "[]")) return
        app.engine.askAssistant(
            text,
            if (chatId.length <= 300) chatId else "",
            requestId.ifBlank { UUID.randomUUID().toString() },
            attachmentsJson.ifBlank { "[]" },
        )
    }


    @JavascriptInterface
    fun discoverModels(baseUrl: String, apiKey: String): String {
        if (baseUrl.length > 1000 || apiKey.length > 500) return JSONObject().put("error", "Invalid provider details.").toString()
        return when (val result = Llm.listModels(baseUrl.trim(), apiKey.trim().ifBlank { app.settings.apiKey() })) {
            is LlmResult.Success -> JSONObject().put("models", JSONArray(result.text)).put("ok", true).toString()
            is LlmResult.Failure -> JSONObject().put("error", result.message).put("ok", false).toString()
        }
    }

    @JavascriptInterface
    fun testAi(requestId: String) {
        app.engine.testAi(requestId.ifBlank { UUID.randomUUID().toString() })
    }

    @JavascriptInterface
    fun react(chatId: String, messageId: String, emoji: String): Boolean {
        if (chatId.isBlank() || messageId.isBlank() || chatId.length > 300) return false
        app.engine.react(chatId, messageId, emoji)
        return true
    }

    @JavascriptInterface
    fun addScheduled(chatId: String, body: String, sendAt: Long): Long {
        if (chatId.isBlank() || chatId.length > 300 || body.isBlank() || body.length > 12_000) return -1L
        return app.engine.addScheduled(chatId, body.trim(), sendAt)
    }

    @JavascriptInterface
    fun deleteScheduled(id: Long) {
        app.engine.deleteScheduled(id)
    }

    @JavascriptInterface
    fun saveQuickReply(json: String): Long = try {
        val id = app.store.saveQuickReply(JSONObject(json))
        if (id > 0) AppEvents.emit("quickReplies", JSONObject())
        id
    } catch (_: Exception) {
        -1L
    }

    @JavascriptInterface
    fun deleteQuickReply(id: Long) {
        app.store.deleteQuickReply(id)
        AppEvents.emit("quickReplies", JSONObject())
    }

    @JavascriptInterface
    fun saveRule(json: String): Long = try {
        val id = app.store.saveRule(JSONObject(json))
        if (id > 0) AppEvents.emit("rules", JSONObject())
        id
    } catch (_: Exception) {
        -1L
    }

    @JavascriptInterface
    fun deleteRule(id: Long) {
        app.store.deleteRule(id)
        AppEvents.emit("rules", JSONObject())
    }

    @JavascriptInterface
    fun searchMessages(query: String): String {
        val ids = app.store.searchChatIds(query.take(120))
        return JSONObject().put("chatIds", JSONArray(ids.toList())).toString()
    }

    @JavascriptInterface
    fun openWhatsApp(chatId: String) {
        main.post { host.showWhatsApp(if (chatId.length <= 300) chatId else "") }
    }

    @JavascriptInterface
    fun showApp() {
        main.post { host.showApp() }
    }

    @JavascriptInterface
    fun setChatWallpaper(file: String) {
        val allowed = setOf("default.png", "san-francisco-bay.jpg", "sonoma-horizon.jpg", "theme-1.jpg", "theme-2.jpg", "utah-evening.jpg")
        if (file.isNotEmpty() && file !in allowed) return
        main.post { host.setChatWallpaper(file) }
    }

    @JavascriptInterface
    fun setBarIcons(darkIcons: Boolean) {
        main.post { host.setBarIcons(darkIcons) }
    }

    @JavascriptInterface
    fun refresh(chatId: String) {
        app.engine.requestChats()
        if (chatId.isNotBlank() && chatId.length <= 300) app.engine.requestMessages(chatId)
    }

    @JavascriptInterface
    fun reconnect() = app.engine.reconnect()

    @JavascriptInterface
    fun logout() = app.engine.logout()

    @JavascriptInterface
    fun clearAssistant() {
        app.store.clearAssistant()
        AppEvents.emit("assistantCleared", JSONObject())
    }

    @JavascriptInterface
    fun clearHistory() {
        app.store.clearHistory()
        AppEvents.emit("chats", JSONObject())
        AppEvents.emit("assistantCleared", JSONObject())
    }

    @JavascriptInterface
    fun previewSound(kind: String) = app.sounds.preview(kind)
}
