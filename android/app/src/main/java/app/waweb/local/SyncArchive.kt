package app.waweb.local

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.DocumentsContract
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/** Durable message archive queue. Archive destinations never interact with WhatsApp sending. */
class SyncArchive(private val app: ClawLinkApplication) {
    private val prefs = app.getSharedPreferences("clawlink_archive_queue", Context.MODE_PRIVATE)
    private val handler = Handler(Looper.getMainLooper())
    private val executor = Executors.newSingleThreadExecutor()
    private val flushGate = Any()
    @Volatile private var lastWriteError: String = ""
    @Volatile private var lastWriteAt: Long = 0L
    @Volatile private var successfulWrites: Long = 0L
    private val worker = Runnable { executor.execute { flush() }; schedule() }
    init { schedule() }
    fun reschedule() = schedule()
    private fun schedule() { handler.removeCallbacks(worker); val configured = app.settings.current().archiveIntervalSec; val seconds = if (configured == 0) 30 else configured; handler.postDelayed(worker, seconds * 1000L) }

    @Synchronized fun enqueue(record: JSONObject) {
        val q = JSONArray(prefs.getString("queue", "[]") ?: "[]")
        val cfg = app.settings.current()
        if (!cfg.localArchiveEnabled && !cfg.obsidianEnabled) return
        val id = record.optString("id")
        if (id.isBlank()) return
        if ((0 until q.length()).any { q.optJSONObject(it)?.optString("id") == id }) return
        q.put(record); prefs.edit().putString("queue", q.toString()).apply()
        if (app.settings.current().archiveIntervalSec == 0) executor.execute { flush() }
    }

    fun statusJson() = JSONObject().apply {
        val s = app.settings.current(); put("localEnabled", s.localArchiveEnabled); put("localSelected", s.localArchiveUri.isNotBlank())
        put("obsidianEnabled", s.obsidianEnabled); put("obsidianConfigured", s.obsidianBaseUrl.isNotBlank() && ObsidianKeyStore(app).get().isNotBlank())
        put("queued", JSONArray(prefs.getString("queue", "[]") ?: "[]").length())
        put("lastWriteError", lastWriteError)
        put("lastWriteAt", lastWriteAt)
        put("successfulWrites", successfulWrites)
    }

    /** Called off the main thread when the tree picker returns a folder. */
    fun destinationChanged() {
        executor.execute {
            if (app.settings.current().localArchiveEnabled) app.store.archiveRows().forEach { enqueue(it) }
            flush()
        }
    }

    // Never hold the queue lock during DocumentsProvider or network I/O: enqueue() is
    // called from the WebView bridge and message-ingest threads.
    fun flush() {
        synchronized(flushGate) {
            val snapshot = synchronized(this) {
                val arr = JSONArray(prefs.getString("queue", "[]") ?: "[]")
                val copy = ArrayList<JSONObject>()
                for (i in 0 until arr.length()) arr.optJSONObject(i)?.let { copy.add(it) }
                copy
            }
            if (snapshot.isEmpty()) return
            val s = app.settings.current()
            val localEnabled = s.localArchiveEnabled
            val localNeeded = localEnabled && s.localArchiveUri.isNotBlank()
            val localAwaitingFolder = localEnabled && s.localArchiveUri.isBlank()
            val obsKey = if (s.obsidianEnabled && s.obsidianBaseUrl.isNotBlank()) ObsidianKeyStore(app).get() else ""
            val obsNeeded = obsKey.isNotBlank()
            val processed = HashMap<String, JSONObject?>()
            for (item in snapshot) {
                val id = item.optString("id")
                var localDone = item.optBoolean("localDone", false)
                var obsDone = item.optBoolean("obsDone", false)
                if (!localDone && localNeeded) {
                    localDone = writeLocal(Uri.parse(s.localArchiveUri), item)
                    if (localDone) {
                        lastWriteError = ""
                        lastWriteAt = System.currentTimeMillis()
                        successfulWrites++
                    }
                }
                if (!obsDone && obsNeeded && s.obsidianEnabled && s.obsidianBaseUrl.isNotBlank()) {
                    obsDone = writeObsidian(s, obsKey, item)
                }
                if ((localNeeded && !localDone) || localAwaitingFolder || (obsNeeded && !obsDone) || (!localNeeded && !localAwaitingFolder && !obsNeeded)) {
                    item.put("localDone", localDone); item.put("obsDone", obsDone); processed[id] = item
                } else {
                    processed[id] = null
                }
            }
            synchronized(this) {
                val current = JSONArray(prefs.getString("queue", "[]") ?: "[]")
                val remain = JSONArray()
                for (i in 0 until current.length()) {
                    val item = current.optJSONObject(i) ?: continue
                    val id = item.optString("id")
                    if (processed.containsKey(id)) {
                        processed[id]?.let { remain.put(it) }
                    } else {
                        // Newly enqueued while this flush was running; keep for the next pass.
                        remain.put(item)
                    }
                }
                prefs.edit().putString("queue", remain.toString()).apply()
            }
        }
    }

    fun backfill() {
        executor.execute { app.store.archiveRows().forEach { enqueue(it) }; flush() }
    }

    private fun line(item: JSONObject): String {
        val ts = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault()).format(Date(item.optLong("timestamp")))
        val direction = if (item.optBoolean("fromMe")) "OUT" else "IN"
        val body = item.optString("body").ifBlank { "[${item.optString("type", "attachment")}]" }.replace("\r", "").take(64000)
        return "\n- **$ts | $direction | ${item.optString("sender").replace("\n", " ")}** — ${body.replace("\n", "  \n  ")} <!-- clawlink:${item.optString("id")} -->\n"
    }

    private fun writeLocal(tree: Uri, item: JSONObject): Boolean {
        return try {
        val resolver = app.contentResolver; val root = DocumentsContract.getTreeDocumentId(tree)
        var parent = DocumentsContract.buildDocumentUriUsingTree(tree, root)
        val parts = ArchiveFormat.relativePath(
            item.optString("kind"),
            item.optString("chatName"),
            item.optLong("timestamp", System.currentTimeMillis()),
            "ClawVault",
        ).split('/')
        for (folder in parts.dropLast(1)) {
            val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getDocumentId(parent))
            var found: Uri? = null
            resolver.query(children, arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)?.use { c -> while (c.moveToNext()) if (c.getString(1) == folder) found = DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0)) }
            parent = found ?: DocumentsContract.createDocument(resolver, parent, DocumentsContract.Document.MIME_TYPE_DIR, folder) ?: return false
        }
        val name = parts.last(); val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getDocumentId(parent)); var file: Uri? = null
        resolver.query(children, arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)?.use { c -> while (c.moveToNext()) if (c.getString(1) == name) file = DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0)) }
        file = file ?: DocumentsContract.createDocument(resolver, parent, "text/markdown", name) ?: return false
        val existing = resolver.openInputStream(file!!)?.bufferedReader()?.use { it.readText() }.orEmpty()
        val id = item.optString("id"); if (existing.contains("<!-- clawlink:$id -->")) return true
        val output = resolver.openOutputStream(file!!, "wt")
        if (output == null) {
            lastWriteError = "The selected folder provider did not open the archive file for writing."
            return false
        }
        output.bufferedWriter(Charsets.UTF_8).use { it.write(existing); it.write(line(item)) }
        true
        } catch (error: Exception) {
            lastWriteError = (error.message ?: error.javaClass.simpleName).take(300)
            false
        }
    }

    private fun writeObsidian(s: AppSettings, authKey: String, item: JSONObject): Boolean {
        return try {
        val url = ArchiveFormat.obsidianUrl(
            s.obsidianBaseUrl,
            s.obsidianVaultPath,
            item.optString("kind"),
            item.optString("chatName"),
            item.optLong("timestamp", System.currentTimeMillis()),
        )
        val conn = URL(url).openConnection() as HttpURLConnection
        val auth = "Bearer " + authKey
        conn.connectTimeout = 5000; conn.readTimeout = 7000; conn.requestMethod = "GET"; conn.setRequestProperty("Authorization", auth)
        val code = conn.responseCode
        val existing = if (code in 200..299) conn.inputStream.bufferedReader().use { it.readText() } else {
            if (code != 404) conn.errorStream?.close()
            ""
        }
        conn.disconnect()
        if (existing.contains("<!-- clawlink:${item.optString("id")} -->")) return true
        val put = URL(url).openConnection() as HttpURLConnection
        put.connectTimeout = 5000; put.readTimeout = 7000; put.requestMethod = "PUT"; put.setRequestProperty("Authorization", auth); put.setRequestProperty("Content-Type", "text/markdown; charset=utf-8"); put.doOutput = true
        put.outputStream.use { it.write((existing + line(item)).toByteArray(Charsets.UTF_8)) }
        val putCode = put.responseCode; if (putCode !in 200..299) put.errorStream?.close(); put.disconnect(); putCode in 200..299
        } catch (_: Exception) { false }
    }

    fun testObsidian(base: String, key: String, path: String): String = try {
        val clean = base.trim().trimEnd('/'); require(clean.startsWith("https://") || clean.startsWith("http://")) { "Enter a valid HTTP(S) address." }; require(key.isNotBlank()) { "Enter the API key." }
        val safePath = path.trim('/').split('/').filter { it.isNotBlank() }.joinToString("/") { java.net.URLEncoder.encode(it, "UTF-8").replace("+", "%20") }
        val c = URL(clean + "/vault/" + safePath).openConnection() as HttpURLConnection; c.connectTimeout = 5000; c.readTimeout = 5000; c.setRequestProperty("Authorization", "Bearer $key"); val code = c.responseCode; c.disconnect()
        if (code in 200..299) JSONObject().put("ok", true).put("message", "Obsidian REST API connection successful.").toString() else JSONObject().put("ok", false).put("message", "Connection returned HTTP $code. Check the address, API key and plugin settings.").toString()
    } catch (e: Exception) { JSONObject().put("ok", false).put("message", e.message ?: "Could not reach Obsidian.").toString() }
}
