package app.waweb.local

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ChatMergeTest {
    @Test
    fun syncMessagesWithoutANameNeverClobberAnExistingRealName() {
        // insertSynced passes chatId.substringBefore('@') as the name candidate.
        val personalId = "15551234567@s.whatsapp.net"
        assertEquals(
            "Maya Chen",
            ChatNameResolver.resolve(personalId, personalId.substringBefore('@'), "Maya Chen"),
        )
        val groupId = "120363000000000001-1600000000@g.us"
        assertEquals(
            "Weekend Hikers",
            ChatNameResolver.resolve(groupId, groupId.substringBefore('@'), "Weekend Hikers"),
        )
        val lidId = "123456789012345@lid"
        assertEquals(
            "Daniel Brooks",
            ChatNameResolver.resolve(lidId, lidId.substringBefore('@'), "Daniel Brooks"),
        )
    }

    @Test
    fun realWhatsAppTitlesReplaceGenericFallbacks() {
        assertEquals("Project Team", ChatNameResolver.resolve("123-456@g.us", "Project Team", "WhatsApp group"))
        assertEquals("Maya Chen", ChatNameResolver.resolve("15551234567@s.whatsapp.net", "Maya Chen", "WhatsApp contact"))
        assertEquals("Maya Chen", ChatNameResolver.resolve("123456789012345@lid", "Maya Chen", "WhatsApp contact"))
    }

    @Test
    fun genericOrIdentifierCandidatesAreNeverUsedOverExistingNames() {
        val id = "15551234567@s.whatsapp.net"
        assertEquals("Maya Chen", ChatNameResolver.resolve(id, "+15551234567", "Maya Chen"))
        assertEquals("Maya Chen", ChatNameResolver.resolve(id, "WhatsApp contact", "Maya Chen"))
        assertEquals("Weekend Hikers", ChatNameResolver.resolve("123-456@g.us", "WhatsApp group", "Weekend Hikers"))
        assertEquals("Weekend Hikers", ChatNameResolver.resolve("123-456@g.us", "123-456", "Weekend Hikers"))
        assertFalse(ChatNameResolver.isGeneric("Maya Chen"))
    }

    @Test
    fun rawIdentifiersAreRejectedAsDisplayNames() {
        assertEquals("WhatsApp group", ChatNameResolver.safeDisplayName("123-456@g.us", "123-456"))
        assertEquals("WhatsApp group", ChatNameResolver.safeDisplayName("123-456@g.us", "123-456@g.us"))
        assertEquals("WhatsApp contact", ChatNameResolver.safeDisplayName("123456789012345@lid", "123456789012345"))
        assertEquals("WhatsApp contact", ChatNameResolver.safeDisplayName("9299409518692@lid", "9299409518692"))
        assertEquals("+233241234567", ChatNameResolver.safeDisplayName("9299409518692@lid", "+233241234567"))
        assertEquals("WhatsApp contact", ChatNameResolver.safeDisplayName("abc@newsletter", "abc"))
        assertEquals("+15551234567", ChatNameResolver.safeDisplayName("15551234567@s.whatsapp.net", ""))
        assertTrue(ChatNameResolver.isGeneric("WhatsApp group"))
        assertTrue(ChatNameResolver.isGeneric("+15551234567"))
    }

    @Test
    fun olderSyncedMessagesDoNotRewindTheChatPreview() {
        val newest = 2_000_000L
        assertFalse(ChatSummary.shouldReplacePreview(newest, 1_000_000L))
        assertTrue(ChatSummary.shouldReplacePreview(newest, 3_000_000L))
        assertTrue(ChatSummary.shouldReplacePreview(newest, newest))
        assertTrue(ChatSummary.shouldReplacePreview(0L, 1_000_000L))
        assertEquals(newest, ChatSummary.latestTimestamp(newest, 1_000_000L))
        assertEquals(3_000_000L, ChatSummary.latestTimestamp(newest, 3_000_000L))
    }
}
