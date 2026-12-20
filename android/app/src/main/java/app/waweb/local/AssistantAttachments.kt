package app.waweb.local

import org.json.JSONArray
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.nio.charset.Charset
import java.nio.charset.StandardCharsets
import java.util.zip.ZipInputStream

/** Classification and bounded text extraction for AI assistant attachments. */
object AssistantAttachments {
    enum class Kind { IMAGE, AUDIO, TEXT, DOCUMENT, VIDEO, ARCHIVE, OTHER }

    data class Item(val name: String, val mime: String, val data: String)

    private val TEXT_MIMES = setOf("application/json", "application/xml", "application/rtf")
    private val TEXT_EXTENSIONS = setOf("txt", "md", "csv", "json", "xml", "html", "htm", "xhtml", "svg", "css", "js", "log", "rtf")
    private val IMAGE_EXTENSIONS = setOf("jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "tif", "tiff")
    private val AUDIO_EXTENSIONS = setOf("mp3", "m4a", "ogg", "opus", "wav", "aac", "amr", "flac")
    private val DOCUMENT_EXTENSIONS = setOf("pdf", "docx", "xlsx", "pptx", "rtf", "odt", "ods", "odp", "epub")
    private val VIDEO_EXTENSIONS = setOf("mp4", "m4v", "mov", "webm", "mkv", "3gp", "avi")
    private val ARCHIVE_EXTENSIONS = setOf("zip")
    private const val MAX_ATTACHMENTS = 12
    private const val MAX_ARCHIVE_ENTRIES = 120
    private const val MAX_ARCHIVE_ENTRY_BYTES = 2 * 1024 * 1024
    private const val MAX_ARCHIVE_TOTAL_BYTES = 10 * 1024 * 1024
    private const val MAX_EXTRACTED_TEXT = 120_000

    fun baseMime(raw: String): String = raw.substringBefore(';').trim().lowercase()

    fun extension(name: String): String =
        name.substringAfterLast('.', "").lowercase()

    fun classify(mime: String, name: String): Kind {
        val clean = baseMime(mime)
        val ext = extension(name)
        return when {
            clean == "image/svg+xml" || ext == "svg" -> Kind.TEXT
            clean.startsWith("image/") || ext in IMAGE_EXTENSIONS -> Kind.IMAGE
            clean.startsWith("audio/") || ext in AUDIO_EXTENSIONS -> Kind.AUDIO
            clean.startsWith("video/") || ext in VIDEO_EXTENSIONS -> Kind.VIDEO
            clean == "application/pdf" || ext in DOCUMENT_EXTENSIONS -> Kind.DOCUMENT
            clean == "application/zip" || ext in ARCHIVE_EXTENSIONS -> Kind.ARCHIVE
            clean.startsWith("text/") || clean in TEXT_MIMES || ext in TEXT_EXTENSIONS -> Kind.TEXT
            else -> Kind.OTHER
        }
    }

    fun inferMime(mime: String, name: String, kind: Kind): String {
        val clean = baseMime(mime)
        if (clean.isNotBlank() && clean != "application/octet-stream") return clean
        return when (extension(name)) {
            "png" -> "image/png"
            "webp" -> "image/webp"
            "gif" -> "image/gif"
            "jpg", "jpeg" -> "image/jpeg"
            "bmp" -> "image/bmp"
            "heic" -> "image/heic"
            "tif", "tiff" -> "image/tiff"
            "mp3" -> "audio/mpeg"
            "m4a" -> "audio/mp4"
            "ogg", "opus" -> "audio/ogg"
            "wav" -> "audio/wav"
            "aac" -> "audio/aac"
            "amr" -> "audio/amr"
            "flac" -> "audio/flac"
            "pdf" -> "application/pdf"
            "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            "pptx" -> "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            "rtf" -> "application/rtf"
            "odt" -> "application/vnd.oasis.opendocument.text"
            "ods" -> "application/vnd.oasis.opendocument.spreadsheet"
            "odp" -> "application/vnd.oasis.opendocument.presentation"
            "epub" -> "application/epub+zip"
            "zip" -> "application/zip"
            "mp4", "m4v" -> "video/mp4"
            "mov" -> "video/quicktime"
            "webm" -> "video/webm"
            "mkv" -> "video/x-matroska"
            "3gp" -> "video/3gpp"
            "avi" -> "video/x-msvideo"
            else -> when (kind) {
                Kind.IMAGE -> "image/jpeg"
                Kind.AUDIO -> "audio/ogg"
                Kind.TEXT -> "text/plain"
                Kind.DOCUMENT, Kind.ARCHIVE, Kind.OTHER -> "application/octet-stream"
                Kind.VIDEO -> "video/mp4"
            }
        }
    }

    /** Extract bounded text from Office/OpenDocument/EPUB/RTF and ZIP files. */
    fun extractDocumentText(name: String, bytes: ByteArray): String {
        if (bytes.isEmpty()) return ""
        val text = when (extension(name)) {
            "docx" -> extractDocx(bytes)
            "xlsx" -> extractXlsx(bytes)
            "pptx" -> extractPptx(bytes)
            "odt", "ods", "odp" -> extractOpenDocument(bytes)
            "epub" -> extractEpub(bytes)
            "rtf" -> extractRtf(bytes)
            "zip" -> extractArchive(bytes)
            else -> ""
        }
        return text.take(MAX_EXTRACTED_TEXT)
    }

    private fun extractDocx(bytes: ByteArray): String {
        val entries = readTextEntries(bytes)
        return entries.filterKeys {
            it == "word/document.xml" || it.startsWith("word/header") || it.startsWith("word/footer")
        }.toSortedMap().values.joinToString("\n") { data ->
            val xml = String(data, StandardCharsets.UTF_8)
            Regex("(?is)<w:p(?:\\s[^>]*)?>(.*?)</w:p>").findAll(xml)
                .map { extractXmlText(it.groupValues[1]) }.filter { it.isNotBlank() }.joinToString("\n")
        }
    }

    private fun extractXlsx(bytes: ByteArray): String {
        val entries = readTextEntries(bytes)
        val sharedXml = entries["xl/sharedStrings.xml"]?.let { String(it, StandardCharsets.UTF_8) }.orEmpty()
        val shared = Regex("(?is)<si(?:\\s[^>]*)?>(.*?)</si>").findAll(sharedXml)
            .map { extractXmlText(it.groupValues[1]) }.toList()
        val output = StringBuilder()
        entries.filterKeys { Regex("xl/worksheets/sheet\\d+\\.xml").matches(it) }
            .toSortedMap().forEach { (_, data) ->
                val xml = String(data, StandardCharsets.UTF_8)
                Regex("(?is)<row(?:\\s[^>]*)?>(.*?)</row>").findAll(xml).forEach { row ->
                    Regex("(?is)<c([^>]*)>(.*?)</c>").findAll(row.groupValues[1]).forEach { cell ->
                        val attrs = cell.groupValues[1]
                        val body = cell.groupValues[2]
                        val ref = Regex("""r="([^"]+)"""").find(attrs)?.groupValues?.get(1).orEmpty()
                        val type = Regex("""t="([^"]+)"""").find(attrs)?.groupValues?.get(1).orEmpty()
                        val raw = Regex("(?is)<v(?:\\s[^>]*)?>(.*?)</v>").find(body)?.groupValues?.get(1)
                        val inline = Regex("(?is)<is(?:\\s[^>]*)?>(.*?)</is>").find(body)?.groupValues?.get(1)
                        val value = when {
                            type == "s" -> raw?.trim()?.toIntOrNull()?.let { shared.getOrNull(it) }.orEmpty()
                            inline != null -> extractXmlText(inline)
                            raw != null -> decodeXml(raw)
                            else -> ""
                        }
                        if (value.isNotBlank()) output.append(ref).append(": ").append(value).append('\n')
                    }
                }
            }
        return output.toString()
    }

    private fun extractPptx(bytes: ByteArray): String {
        val entries = readTextEntries(bytes)
        return entries.filterKeys { Regex("ppt/slides/slide\\d+\\.xml").matches(it) }
            .toSortedMap().values.joinToString("\n") { data ->
                val xml = String(data, StandardCharsets.UTF_8)
                Regex("(?is)<a:p(?:\\s[^>]*)?>(.*?)</a:p>").findAll(xml)
                    .map { extractXmlText(it.groupValues[1]) }.filter { it.isNotBlank() }.joinToString("\n")
            }
    }

    private fun extractOpenDocument(bytes: ByteArray): String {
        val xml = readTextEntries(bytes)["content.xml"]?.let { String(it, StandardCharsets.UTF_8) }.orEmpty()
        return Regex("(?is)<text:p(?:\\s[^>]*)?>(.*?)</text:p>").findAll(xml)
            .map { extractXmlText(it.groupValues[1]) }.filter { it.isNotBlank() }.joinToString("\n")
    }

    private fun extractEpub(bytes: ByteArray): String {
        val entries = readTextEntries(bytes)
        return entries.filterKeys { it.endsWith(".xhtml", true) || it.endsWith(".html", true) || it.endsWith(".htm", true) }
            .toSortedMap().values.joinToString("\n") { data -> extractXmlText(String(data, StandardCharsets.UTF_8)) }
    }

    private fun extractRtf(bytes: ByteArray): String {
        val raw = String(bytes, Charset.forName("windows-1252"))
        return raw.replace(Regex("""(?i)\\par[d]?"""), "\n")
            .replace(Regex("""(?i)\\tab"""), " ")
            .replace(Regex("""\\'[0-9a-fA-F]{2}"""), " ")
            .replace(Regex("""\\[a-zA-Z]+-?\d* ?"""), " ")
            .replace(Regex("[{}]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
    }

    private fun extractArchive(bytes: ByteArray): String {
        val entries = readTextEntries(bytes)
        val output = StringBuilder("Archive contents:\n")
        for ((name, data) in entries.toSortedMap()) {
            if (output.length >= MAX_EXTRACTED_TEXT) break
            output.append("\nFile: ").append(name).append('\n')
            val ext = extension(name)
            val text = when {
                ext == "rtf" -> extractDocumentText(name, data)
                ext in TEXT_EXTENSIONS -> decodeXml(String(data, StandardCharsets.UTF_8))
                ext in DOCUMENT_EXTENSIONS && ext != "pdf" && ext != "epub" -> extractDocumentText(name, data)
                else -> ""
            }
            if (text.isNotBlank()) output.append(text).append('\n')
        }
        return output.toString()
    }

    private fun readTextEntries(bytes: ByteArray): Map<String, ByteArray> {
        val result = linkedMapOf<String, ByteArray>()
        var total = 0
        var count = 0
        runCatching {
            ZipInputStream(ByteArrayInputStream(bytes)).use { zip ->
                while (count < MAX_ARCHIVE_ENTRIES) {
                    val entry = zip.nextEntry ?: break
                    count++
                    val name = entry.name
                    val ext = extension(name)
                    val allowed = !entry.isDirectory && (
                        ext in TEXT_EXTENSIONS || ext in DOCUMENT_EXTENSIONS ||
                            name == "word/document.xml" || name == "xl/sharedStrings.xml" ||
                            name.startsWith("word/header") || name.startsWith("word/footer") ||
                            name.startsWith("ppt/slides/") || name == "content.xml" ||
                            name.startsWith("xl/worksheets/")
                        )
                    if (allowed && total < MAX_ARCHIVE_TOTAL_BYTES) {
                        val out = ByteArrayOutputStream()
                        val buffer = ByteArray(8192)
                        var entryBytes = 0
                        while (entryBytes < MAX_ARCHIVE_ENTRY_BYTES && total < MAX_ARCHIVE_TOTAL_BYTES) {
                            val limit = minOf(buffer.size, MAX_ARCHIVE_ENTRY_BYTES - entryBytes, MAX_ARCHIVE_TOTAL_BYTES - total)
                            val read = zip.read(buffer, 0, limit)
                            if (read <= 0) break
                            out.write(buffer, 0, read)
                            entryBytes += read
                            total += read
                        }
                        if (entryBytes > 0) result[name] = out.toByteArray()
                    }
                    zip.closeEntry()
                }
            }
        }
        return result
    }

    private fun extractXmlText(xml: String): String = decodeXml(
        xml.replace(Regex("(?is)</(?:w:p|a:p|text:p|p|tr|row|c)>"), "\n")
            .replace(Regex("(?is)<[^>]+>"), " "),
    ).replace(Regex("\\s+"), " ").trim()

    private fun decodeXml(value: String): String = value
        .replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
        .replace("&quot;", "\"").replace("&apos;", "'")
        .replace("&#39;", "'").replace("&#10;", "\n").replace("&#13;", "\n")

    fun parse(json: String): List<Item> {
        val array = runCatching { JSONArray(json.ifBlank { "[]" }) }.getOrDefault(JSONArray())
        val out = ArrayList<Item>()
        for (index in 0 until array.length()) {
            if (out.size >= MAX_ATTACHMENTS) break
            val item = array.optJSONObject(index) ?: continue
            val name = item.optString("name").trim().take(200).ifBlank { "attachment" }
            val mime = item.optString("mime").trim().take(120)
            val data = item.optString("data")
            if (data.isBlank()) continue
            out.add(Item(name, mime, data))
        }
        return out
    }
}
