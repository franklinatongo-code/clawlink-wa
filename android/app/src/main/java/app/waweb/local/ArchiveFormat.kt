package app.waweb.local

import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** Pure archive path and URL formatting helpers shared by SyncArchive and JVM tests. */
object ArchiveFormat {
    fun safeName(value: String): String =
        value.replace(Regex("[^A-Za-z0-9 _.-]"), "_").trim().take(80).ifBlank { "Unknown" }

    fun relativePath(
        kind: String,
        chatName: String,
        timestamp: Long,
        root: String,
        timeZone: TimeZone = TimeZone.getDefault(),
    ): String {
        val date = Date(timestamp)
        fun format(pattern: String): String =
            SimpleDateFormat(pattern, Locale.US).apply { this.timeZone = timeZone }.format(date)
        val category = when (kind) {
            "channel" -> "Channels"
            "group" -> "Groups"
            else -> "Personal Chats"
        }
        return listOf(
            root.trim('/'),
            category,
            format("yyyy"),
            format("MM"),
            format("dd"),
            safeName(chatName) + ".md",
        ).filter { it.isNotBlank() }.joinToString("/")
    }

    fun encodeSegment(segment: String): String =
        URLEncoder.encode(segment, "UTF-8").replace("+", "%20")

    fun obsidianUrl(
        baseUrl: String,
        vaultPath: String,
        kind: String,
        chatName: String,
        timestamp: Long,
        timeZone: TimeZone = TimeZone.getDefault(),
    ): String {
        val relative = relativePath(kind, chatName, timestamp, vaultPath, timeZone)
        val encoded = relative.split('/').joinToString("/") { encodeSegment(it) }
        return baseUrl.trim().trimEnd('/') + "/vault/" + encoded
    }
}
