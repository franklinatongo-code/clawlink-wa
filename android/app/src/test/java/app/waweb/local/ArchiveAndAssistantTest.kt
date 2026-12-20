package app.waweb.local

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.nio.charset.StandardCharsets
import java.util.TimeZone
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class ArchiveAndAssistantTest {
    private val utc = TimeZone.getTimeZone("UTC")
    private val timestamp = 1_797_677_103_000L // 2026-12-19 10:45:03 UTC

    @Test
    fun archivePathsAreStableAndSanitized() {
        val grouped = ArchiveFormat.relativePath("group", "Weekend Hikers", timestamp, "ClawVault", utc)
        assertEquals("ClawVault/Groups/2026/12/19/Weekend Hikers.md", grouped)

        val channel = ArchiveFormat.relativePath("channel", "News/Updates?", timestamp, "/ClawVault/", utc)
        assertEquals("ClawVault/Channels/2026/12/19/News_Updates_.md", channel)

        val personal = ArchiveFormat.relativePath("personal", "Maya Chen", timestamp, "", utc)
        assertEquals("Personal Chats/2026/12/19/Maya Chen.md", personal)

        assertEquals("Unknown", ArchiveFormat.safeName("  "))
    }

    @Test
    fun obsidianUrlsEncodeSpacesExactlyOnce() {
        val url = ArchiveFormat.obsidianUrl(
            "https://192.168.1.10:27124/",
            "Claw Vault",
            "personal",
            "Maya Chen",
            timestamp,
            utc,
        )
        assertEquals(
            "https://192.168.1.10:27124/vault/Claw%20Vault/Personal%20Chats/2026/12/19/Maya%20Chen.md",
            url,
        )
        assertFalse(url.contains("%2520"))

        val groupUrl = ArchiveFormat.obsidianUrl("http://host:27124", "ClawVault", "group", "Weekend Hikers", timestamp, utc)
        assertEquals("http://host:27124/vault/ClawVault/Groups/2026/12/19/Weekend%20Hikers.md", groupUrl)
    }

    @Test
    fun assistantAttachmentClassificationUsesMimeAndFilenameFallbacks() {
        assertEquals(AssistantAttachments.Kind.IMAGE, AssistantAttachments.classify("image/png", "photo.png"))
        assertEquals(AssistantAttachments.Kind.AUDIO, AssistantAttachments.classify("audio/ogg; codecs=opus", "note.ogg"))
        assertEquals(AssistantAttachments.Kind.TEXT, AssistantAttachments.classify("text/plain; charset=utf-8", "notes.txt"))
        assertEquals(AssistantAttachments.Kind.TEXT, AssistantAttachments.classify("application/json", "data.bin"))
        assertEquals(AssistantAttachments.Kind.TEXT, AssistantAttachments.classify("application/octet-stream", "notes.md"))
        assertEquals(AssistantAttachments.Kind.TEXT, AssistantAttachments.classify("", "transcript.txt"))
        assertEquals(AssistantAttachments.Kind.DOCUMENT, AssistantAttachments.classify("application/pdf", "report.pdf"))
        assertEquals(AssistantAttachments.Kind.DOCUMENT, AssistantAttachments.classify("application/octet-stream", "report.docx"))
        assertEquals(AssistantAttachments.Kind.ARCHIVE, AssistantAttachments.classify("application/octet-stream", "archive.zip"))
        assertEquals(AssistantAttachments.Kind.VIDEO, AssistantAttachments.classify("video/mp4", "clip.mp4"))
        assertEquals(AssistantAttachments.Kind.IMAGE, AssistantAttachments.classify("image/tiff", "scan.tif"))
        assertEquals(AssistantAttachments.Kind.TEXT, AssistantAttachments.classify("image/svg+xml", "diagram.svg"))
        assertEquals(AssistantAttachments.Kind.IMAGE, AssistantAttachments.classify("", "photo.jpg"))
        assertEquals(AssistantAttachments.Kind.AUDIO, AssistantAttachments.classify("application/octet-stream", "voice.opus"))
        assertEquals("image/png", AssistantAttachments.inferMime("", "photo.png", AssistantAttachments.Kind.IMAGE))
        assertEquals("audio/mpeg", AssistantAttachments.inferMime("application/octet-stream", "track.mp3", AssistantAttachments.Kind.AUDIO))
        assertEquals("text/plain", AssistantAttachments.inferMime("", "notes.md", AssistantAttachments.Kind.TEXT))
        assertEquals("application/vnd.openxmlformats-officedocument.wordprocessingml.document", AssistantAttachments.inferMime("", "report.docx", AssistantAttachments.Kind.DOCUMENT))
        assertEquals("video/mp4", AssistantAttachments.inferMime("", "clip.mp4", AssistantAttachments.Kind.VIDEO))
    }

    @Test
    fun assistantAttachmentParsingSkipsInvalidItemsAndCapsCount() {
        assertTrue(AssistantAttachments.parse("not json").isEmpty())
        val items = AssistantAttachments.parse(
            JSONArray().apply {
                put(JSONObject().put("name", "notes.md").put("mime", "").put("data", "data:text/markdown;base64,SGk="))
                put(JSONObject().put("name", "empty.txt").put("mime", "text/plain").put("data", ""))
                put(JSONObject().put("name", "").put("mime", "text/plain").put("data", "SGk="))
                for (i in 0 until 20) {
                    put(JSONObject().put("name", "f$i.txt").put("mime", "text/plain").put("data", "SGk="))
                }
            }.toString(),
        )
        assertEquals(12, items.size)
        assertEquals("attachment", items[1].name)
        assertEquals("notes.md", items[0].name)
    }

    @Test
    fun llmPayloadIncludesAllValidUniqueImages() {
        val image = "data:image/png;base64,AAAA"
        val second = "data:image/jpeg;base64,BBBB"
        val tooLarge = "data:image/png;base64," + "x".repeat(Llm.MAX_IMAGE_DATA_URL + 1)
        val messages = listOf(
            LlmMessage("user", "first", imageDataUrl = image, imageDataUrls = listOf(image, second, "data:text/plain;base64,CCCC", tooLarge)),
            LlmMessage("assistant", "answered"),
            LlmMessage("user", "second"),
        )
        val payload = Llm.buildPayload(AppSettings(model = "vision-model", contextMessages = 12), messages, "system prompt")
        val array = payload.getJSONArray("messages")
        assertEquals(4, array.length())
        assertEquals("system", array.getJSONObject(0).getString("role"))
        val first = array.getJSONObject(1)
        val parts = first.getJSONArray("content")
        assertEquals(3, parts.length())
        assertEquals("text", parts.getJSONObject(0).getString("type"))
        assertEquals(image, parts.getJSONObject(1).getJSONObject("image_url").getString("url"))
        assertEquals(second, parts.getJSONObject(2).getJSONObject("image_url").getString("url"))
        assertEquals("answered", array.getJSONObject(2).getString("content"))
        assertEquals("second", array.getJSONObject(3).getString("content"))
    }

    @Test
    fun docxAndPptxExtractReadableText() {
        val docx = zipBytes(
            "word/document.xml" to "<w:document><w:body><w:p><w:r><w:t>Hello ClawLink</w:t></w:r></w:p></w:body></w:document>",
        )
        assertTrue(AssistantAttachments.extractDocumentText("brief.docx", docx).contains("Hello ClawLink"))

        val pptx = zipBytes(
            "ppt/slides/slide1.xml" to "<p:sld><a:p><a:r><a:t>Quarterly review</a:t></a:r></a:p></p:sld>",
        )
        assertTrue(AssistantAttachments.extractDocumentText("slides.pptx", pptx).contains("Quarterly review"))
    }

    @Test
    fun xlsxResolvesSharedStringsAndCellValues() {
        val xlsx = zipBytes(
            "xl/sharedStrings.xml" to "<sst><si><t>Revenue</t></si></sst>",
            "xl/worksheets/sheet1.xml" to "<worksheet><sheetData><row r=\"1\"><c r=\"A1\" t=\"s\"><v>0</v></c><c r=\"B1\"><v>1200</v></c></row></sheetData></worksheet>",
        )
        val text = AssistantAttachments.extractDocumentText("figures.xlsx", xlsx)
        assertTrue(text.contains("A1: Revenue"))
        assertTrue(text.contains("B1: 1200"))
    }

    @Test
    fun openDocumentAndEpubExtractText() {
        val odt = zipBytes(
            "content.xml" to "<office:document-content><office:body><text:p>OpenDocument text</text:p></office:body></office:document-content>",
        )
        assertTrue(AssistantAttachments.extractDocumentText("notes.odt", odt).contains("OpenDocument text"))

        val epub = zipBytes(
            "OEBPS/chapter.xhtml" to "<html><body><p>EPUB chapter text</p></body></html>",
        )
        assertTrue(AssistantAttachments.extractDocumentText("book.epub", epub).contains("EPUB chapter text"))
    }

    @Test
    fun rtfAndZipArchivesExtractTextSafely() {
        val rtf = """{\rtf1\ansi Hello\par ClawLink}""".toByteArray(StandardCharsets.UTF_8)
        val rtfText = AssistantAttachments.extractDocumentText("notes.rtf", rtf)
        assertTrue(rtfText.contains("Hello"))
        assertTrue(rtfText.contains("ClawLink"))
        assertFalse(rtfText.contains("rtf1"))

        val archive = zipBytes("readme.txt" to "Archive hello")
        val archiveText = AssistantAttachments.extractDocumentText("bundle.zip", archive)
        assertTrue(archiveText.contains("Archive hello"))
    }

    private fun zipBytes(vararg entries: Pair<String, String>): ByteArray {
        val output = ByteArrayOutputStream()
        ZipOutputStream(output).use { zip ->
            entries.forEach { (name, value) ->
                zip.putNextEntry(ZipEntry(name))
                zip.write(value.toByteArray(StandardCharsets.UTF_8))
                zip.closeEntry()
            }
        }
        return output.toByteArray()
    }
}
