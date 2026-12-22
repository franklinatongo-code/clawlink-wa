package app.waweb.local

import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.provider.ContactsContract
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
    fun getChatCount(): Int = app.store.chatCount()

    @JavascriptInterface
    fun getThemeSnapshot(): String {
        val settings = app.settings.publicJson()
        return JSONObject().put("settings", JSONObject()
            .put("theme", settings.optString("theme", "DARK"))
            .put("accent", settings.optString("accent", "BLUE")))
            .toString()
    }

    @JavascriptInterface
    fun getSnapshot(): String = JSONObject()
        .put("version", BuildConfig.VERSION_NAME)
        .put("state", app.engine.stateJson())
        .put("settings", app.settings.publicJson())
        .put("chats", app.store.chatsJson())
        .put("stats", app.store.statsJson())
        .put("selectedChatIds", org.json.JSONArray(app.store.selectedChatIds().toList()))
        .put("assistant", app.store.assistantJson())
        .put("scheduled", app.store.scheduledJson())
        .put("quickReplies", app.store.quickRepliesJson())
        .put("rules", app.store.rulesJson())
        .toString()

    @JavascriptInterface
    fun setChatAvatar(chatId: String, dataUrl: String): Boolean = app.store.setCustomChatAvatar(chatId, dataUrl)

    @JavascriptInterface
    fun clearChatAvatar(chatId: String): Boolean = app.store.clearCustomChatAvatar(chatId)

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
    fun getOlderMessages(chatId: String, beforeTimestamp: String, beforeRowId: String, limit: String): String {
        if (chatId.isBlank() || chatId.length > 300) return "[]"
        val timestamp = beforeTimestamp.toLongOrNull() ?: return "[]"
        val rowId = beforeRowId.toLongOrNull() ?: return "[]"
        val pageSize = (limit.toIntOrNull() ?: 80).coerceIn(1, 120)
        return app.store.messagesJson(chatId, pageSize, timestamp, rowId).toString()
    }

    @JavascriptInterface
    fun openAddContact(name: String, phone: String, email: String): Boolean {
        val cleanName = name.trim().take(80)
        val cleanPhone = phone.trim().take(24)
        val cleanEmail = email.trim().take(120)
        val digits = cleanPhone.filter { it.isDigit() }
        if (cleanName.isBlank() || digits.length !in 7..15) return false
        if (cleanEmail.isNotBlank() && !android.util.Patterns.EMAIL_ADDRESS.matcher(cleanEmail).matches()) return false
        return try {
            val intent = Intent(Intent.ACTION_INSERT).apply {
                type = ContactsContract.Contacts.CONTENT_TYPE
                putExtra(ContactsContract.Intents.Insert.NAME, cleanName)
                putExtra(ContactsContract.Intents.Insert.PHONE, cleanPhone)
                if (cleanEmail.isNotBlank()) putExtra(ContactsContract.Intents.Insert.EMAIL, cleanEmail)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            app.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun openExternalLink(value: String): Boolean {
        val uri = runCatching { Uri.parse(value.trim()) }.getOrNull() ?: return false
        if (uri.scheme?.lowercase() !in setOf("http", "https", "mailto", "tel")) return false
        if (uri.scheme?.lowercase() in setOf("http", "https") && uri.host.isNullOrBlank()) return false
        return try {
            val intent = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            app.startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun openMedia(url: String): Boolean {
        val file = resolveMediaFile(url) ?: return false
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
    fun saveMedia(url: String, requestedName: String): Boolean {
        val file = resolveMediaFile(url) ?: return false
        if (Build.VERSION.SDK_INT < 29) return false
        val fallbackName = "ClawLink-attachment." + file.extension.ifBlank { "bin" }
        val safeName = requestedName.trim()
            .replace(Regex("[^A-Za-z0-9._ -]"), "_")
            .trim('.')
            .take(160)
            .ifBlank { fallbackName }
        val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.extension.lowercase())
            ?: "application/octet-stream"
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
            put(MediaStore.MediaColumns.MIME_TYPE, mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/ClawLink")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val resolver = app.contentResolver
        val destination = runCatching {
            resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
        }.getOrNull() ?: return false
        return try {
            val output = resolver.openOutputStream(destination) ?: throw IllegalStateException("Download stream unavailable")
            output.use { stream -> file.inputStream().use { input -> input.copyTo(stream) } }
            val completed = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
            resolver.update(destination, completed, null, null)
            true
        } catch (_: Exception) {
            runCatching { resolver.delete(destination, null, null) }
            false
        }
    }

    private fun resolveMediaFile(url: String): File? {
        val prefix = "https://appassets.androidplatform.net/media/"
        if (!url.startsWith(prefix)) return null
        val name = url.removePrefix(prefix).substringBefore('?').substringBefore('#')
        if (name.isBlank() || name.length > 160 || name.contains('/') || name.contains(92.toChar()) || name.contains("..")) return null
        return File(File(app.filesDir, "clawlink-media"), name).takeIf { it.isFile }
    }

    @JavascriptInterface
    fun saveSettings(json: String): String = try {
        if (json.length > 300_000) throw IllegalArgumentException("Settings payload too large")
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
    fun testObsidian(requestId: String, baseUrl: String, apiKey: String, vaultPath: String) {
        if (requestId.length > 120 || baseUrl.length > 1000 || apiKey.length > 500 || vaultPath.length > 500) {
            AppEvents.emit("obsidianResult", JSONObject().put("requestId", requestId.take(120)).put("ok", false).put("message", "Check the Obsidian address and API key."))
            return
        }
        // Network tests must not block the WebView JavaScript bridge thread.
        Thread {
            val effectiveKey = apiKey.trim().ifBlank { ObsidianKeyStore(app).get() }
            val parsed = try {
                JSONObject(app.archive.testObsidian(baseUrl, effectiveKey, vaultPath))
            } catch (_: Exception) {
                JSONObject().put("ok", false).put("message", "Could not reach Obsidian.")
            }
            AppEvents.emit("obsidianResult", parsed.put("requestId", requestId))
        }.start()
    }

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

    /** Replace the native AI reply allowlist (used by ReplyPolicy SELECTED scope). */
    @JavascriptInterface
    fun setSelectedChats(json: String): Boolean {
        if (json.isBlank() || json.length > 400_000) return false
        return try {
            val array = JSONArray(json)
            val ids = linkedSetOf<String>()
            for (index in 0 until array.length()) {
                if (ids.size >= 5_000) break
                val raw = array.optString(index).trim()
                if (raw.length !in 5..300) continue
                if (raw == "status@broadcast") continue
                if (!(raw.endsWith("@c.us") || raw.endsWith("@s.whatsapp.net") ||
                            raw.endsWith("@lid") || raw.endsWith("@g.us") || raw.endsWith("@newsletter"))
                ) continue
                ids.add(raw)
            }
            app.store.setSelectedChats(ids.toList())
            AppEvents.emit("settings", app.settings.publicJson())
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun getSelectedChats(): String = JSONArray(app.store.selectedChatIds().toList()).toString()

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
    fun downloadMedia(chatId: String, messageId: String): Boolean {
        if (chatId.isBlank() || chatId.length > 300 || messageId.isBlank() || messageId.length > 400) return false
        return app.engine.downloadMedia(chatId, messageId)
    }

    @JavascriptInterface
    fun sendMedia(chatId: String, dataUrl: String, filename: String, caption: String, asVoice: Boolean, asSticker: Boolean): String {
        if (chatId.isBlank() || chatId.length > 300 || dataUrl.length > 23_000_000) {
            return JSONObject().put("error", "Choose a file up to 16 MB.").toString()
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
    fun discoverModels(requestId: String, baseUrl: String, apiKey: String) {
        if (requestId.length > 120 || baseUrl.length > 1000 || apiKey.length > 500) {
            AppEvents.emit("modelsResult", JSONObject().put("requestId", requestId.take(120)).put("ok", false).put("error", "Invalid provider details."))
            return
        }
        // Provider discovery can take seconds; run it off the bridge thread and
        // report back asynchronously so the interface stays responsive.
        Thread {
            val payload = when (val result = Llm.listModels(baseUrl.trim(), apiKey.trim().ifBlank { app.settings.apiKey() })) {
                is LlmResult.Success -> JSONObject().put("ok", true).put("models", JSONArray(result.text))
                is LlmResult.Failure -> JSONObject().put("ok", false).put("error", result.message)
            }
            AppEvents.emit("modelsResult", payload.put("requestId", requestId))
        }.start()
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
    fun deleteMessage(chatId: String, messageId: String): Boolean {
        if (chatId.isBlank() || messageId.isBlank() || chatId.length > 300 || messageId.length > 400) return false
        val removed = app.store.deleteMessage(chatId, messageId)
        if (removed) AppEvents.emit("messages", JSONObject().put("chatId", chatId))
        return removed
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
    fun requestPhonePairing(phoneNumber: String) {
        val normalized = phoneNumber.trim().replace(Regex("[^0-9+]"), "")
        if (!Regex("^\\+?[0-9]{7,15}$").matches(normalized)) {
            AppEvents.emit("phone_pairing", JSONObject().put("status", "ERROR").put("detail", "Enter a valid phone number with country code."))
            return
        }
        app.engine.requestPhonePairing(normalized)
    }

    @JavascriptInterface
    fun requestPairing() {
        app.engine.cancelPhonePairing()
        // The WhatsApp Web runtime stays hidden in its persistent WebView. Only
        // the QR image and connection state are surfaced in ClawLink's own UI.
        app.engine.reconnect()
    }

    @JavascriptInterface
    fun openWhatsApp(chatId: String) {
        // Compatibility for older UI actions: never expose or navigate to the
        // WhatsApp Web screen. Keep the engine in the background and let the
        // native ClawLink interface handle the conversation.
        app.engine.requestLive()
        if (chatId.isNotBlank() && chatId.length <= 300) app.engine.openChat(chatId)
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
    fun startNarration(itemsJson: String): Boolean {
        if (itemsJson.isBlank() || itemsJson.length > 1_500_000) return false
        return try {
            val input = JSONArray(itemsJson)
            val safe = JSONArray()
            for (i in 0 until minOf(input.length(), 400)) {
                val item = input.optJSONObject(i) ?: continue
                val text = item.optString("text").trim().take(3500)
                if (text.isBlank()) continue
                val kind = item.optString("kind").takeIf { it in setOf("incoming", "outgoing", "description") } ?: "incoming"
                safe.put(JSONObject().put("text", text).put("kind", kind)
                    .put("sender", item.optString("sender").take(180))
                    .put("id", item.optString("id").take(400))
                    .put("chatId", item.optString("chatId").take(300)))
            }
            if (safe.length() == 0) false else { NarrationService.start(app, safe); true }
        } catch (_: Exception) { false }
    }

    @JavascriptInterface
    fun getPendingNarration(chatId: String): String {
        if (chatId.isBlank() || chatId.length > 300) return "[]"
        return app.store.pendingNarrationJson(chatId).toString()
    }

    @JavascriptInterface
    fun stopNarration() = NarrationService.stop(app)

    @JavascriptInterface
    fun controlNarration(action: String) { if (action in setOf("pause", "resume", "skip")) NarrationService.control(app, action) }

    @JavascriptInterface
    fun setLiveNarration(enabled: Boolean) {
        NarrationService.setLive(app, enabled)
    }

    @JavascriptInterface
    fun isLiveNarrationEnabled(): Boolean = NarrationService.isLiveEnabled(app)

    @JavascriptInterface
    fun setChatNarrationEnabled(chatId: String, enabled: Boolean) {
        if (chatId.isNotBlank() && chatId.length <= 300) NarrationService.setChatEnabled(app, chatId, enabled)
    }

    @JavascriptInterface
    fun previewSound(kind: String) {
        if (kind == "vibration") app.sounds.previewVibration() else app.sounds.preview(kind)
    }
}
