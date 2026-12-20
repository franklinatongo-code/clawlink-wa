package app.waweb.local

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReplyPolicyTest {
    private val base = PolicyConfig(
        automationEnabled = true,
        directScope = "NEW",
        groupScope = "OFF",
        quietHours = false,
    )

    @Test
    fun masterSwitchAlwaysWins() {
        val decision = ReplyPolicy.decide(base.copy(automationEnabled = false), false, false, false, ReplyPolicy.ALWAYS)
        assertFalse(decision.allowed)
    }

    @Test
    fun newScopeOnlyAnswersFirstConversationWithUnknownDirectChat() {
        assertTrue(ReplyPolicy.decide(base, false, false, false, ReplyPolicy.DEFAULT).allowed)
        assertFalse(ReplyPolicy.decide(base, false, true, false, ReplyPolicy.DEFAULT).allowed)
        assertFalse(ReplyPolicy.decide(base, true, false, false, ReplyPolicy.DEFAULT).allowed)
    }

    @Test
    fun groupMentionsRequireBothGroupAndMention() {
        val config = base.copy(groupScope = "MENTIONS")
        assertTrue(ReplyPolicy.decide(config, true, true, true, ReplyPolicy.DEFAULT).allowed)
        assertFalse(ReplyPolicy.decide(config, true, true, false, ReplyPolicy.DEFAULT).allowed)
        assertFalse(ReplyPolicy.decide(config, false, true, true, ReplyPolicy.DEFAULT).allowed)
    }

    @Test
    fun perChatOverridesAreHardBoundaries() {
        val selected = base.copy(directScope = "SELECTED")
        assertFalse(ReplyPolicy.decide(selected, false, true, false, ReplyPolicy.DEFAULT).allowed)
        assertTrue(ReplyPolicy.decide(selected, false, true, false, ReplyPolicy.ALWAYS).allowed)
        assertFalse(ReplyPolicy.decide(selected, false, true, false, ReplyPolicy.NEVER).allowed)
        assertTrue(ReplyPolicy.decide(base.copy(groupScope = "OFF"), true, true, false, ReplyPolicy.ALWAYS).allowed)
    }

    @Test
    fun restrictedScopesBlockDeterministicAndAiReplyPathsAtTheSharedPolicyBoundary() {
        val off = base.copy(directScope = "OFF", groupScope = "OFF")
        assertFalse(ReplyPolicy.decide(off, false, false, false, ReplyPolicy.DEFAULT).allowed)
        assertFalse(ReplyPolicy.decide(off, true, true, true, ReplyPolicy.DEFAULT).allowed)

        val newOnly = base.copy(directScope = "NEW")
        assertTrue(ReplyPolicy.decide(newOnly, false, false, false, ReplyPolicy.DEFAULT).allowed)
        assertFalse(ReplyPolicy.decide(newOnly, false, true, false, ReplyPolicy.DEFAULT).allowed)
    }

    @Test
    fun quietHoursBlockEvenAnOverride() {
        assertFalse(ReplyPolicy.decide(base.copy(quietHours = true), false, false, false, ReplyPolicy.ALWAYS).allowed)
    }

    @Test
    fun quietHoursHandleOvernightRangesAndBoundaries() {
        assertTrue(QuietHours.isActive("22:00", "07:00", 23 * 60))
        assertTrue(QuietHours.isActive("22:00", "07:00", 6 * 60))
        assertFalse(QuietHours.isActive("22:00", "07:00", 12 * 60))
        assertTrue(QuietHours.isActive("09:00", "17:00", 9 * 60))
        assertFalse(QuietHours.isActive("09:00", "17:00", 17 * 60))
        assertFalse(QuietHours.isActive("bad", "17:00", 10 * 60))
    }

    @Test
    fun selectedScopeChecksTheNativeAllowlistForDirectAndGroupChats() {
        val config = base.copy(
            directScope = "SELECTED",
            groupScope = "SELECTED",
            selectedChatIds = setOf(
                "15550000001@c.us",
                "15550000002@s.whatsapp.net",
                "120363000000000001@g.us",
            ),
        )
        assertTrue(
            ReplyPolicy.decide(config, false, true, false, ReplyPolicy.DEFAULT, chatId = "15550000001@c.us").allowed,
        )
        assertTrue(
            ReplyPolicy.decide(config, false, true, false, ReplyPolicy.DEFAULT, chatId = "15550000002@s.whatsapp.net").allowed,
        )
        assertTrue(
            ReplyPolicy.decide(config, true, true, false, ReplyPolicy.DEFAULT, chatId = "120363000000000001@g.us").allowed,
        )
        assertFalse(
            ReplyPolicy.decide(config, false, true, false, ReplyPolicy.DEFAULT, chatId = "15550000003@c.us").allowed,
        )
        assertFalse(
            ReplyPolicy.decide(config, true, true, true, ReplyPolicy.DEFAULT, chatId = "120363000000000002@g.us").allowed,
        )
        // Missing chat identity can never be allowlisted implicitly.
        assertFalse(ReplyPolicy.decide(config, false, false, false, ReplyPolicy.DEFAULT).allowed)
        // An empty allowlist denies every chat.
        assertFalse(
            ReplyPolicy.decide(base.copy(directScope = "SELECTED"), false, false, false, ReplyPolicy.DEFAULT, chatId = "15550000001@c.us").allowed,
        )
    }

    @Test
    fun selectedScopeStillHonoursNeverOverridesMasterSwitchAndQuietHours() {
        val config = base.copy(
            directScope = "SELECTED",
            groupScope = "SELECTED",
            selectedChatIds = setOf("15550000001@c.us"),
        )
        assertFalse(
            ReplyPolicy.decide(config, false, true, false, ReplyPolicy.NEVER, chatId = "15550000001@c.us").allowed,
        )
        assertFalse(
            ReplyPolicy.decide(config.copy(automationEnabled = false), false, true, false, ReplyPolicy.ALWAYS, chatId = "15550000001@c.us").allowed,
        )
        assertFalse(
            ReplyPolicy.decide(config.copy(quietHours = true), false, true, false, ReplyPolicy.ALWAYS, chatId = "15550000001@c.us").allowed,
        )
        // Explicit per-chat ALWAYS remains an intentional override for a non-allowlisted chat.
        assertTrue(
            ReplyPolicy.decide(config, false, true, false, ReplyPolicy.ALWAYS, chatId = "15550000009@c.us").allowed,
        )
    }

    @Test
    fun channelChatsAreNeverAutomatedEvenWithExplicitOverrides() {
        val all = base.copy(directScope = "ALL", groupScope = "ALL")
        assertFalse(
            ReplyPolicy.decide(all, false, false, false, ReplyPolicy.DEFAULT, isChannel = true, chatId = "123@g.us").allowed,
        )
        assertFalse(
            ReplyPolicy.decide(all, false, true, true, ReplyPolicy.ALWAYS, isChannel = true, chatId = "123@g.us").allowed,
        )
        // A newsletter ID is blocked independently of metadata hints.
        assertFalse(
            ReplyPolicy.decide(
                base.copy(directScope = "SELECTED", selectedChatIds = setOf("120363000000000009@newsletter")),
                false, true, false, ReplyPolicy.DEFAULT, isChannel = true, chatId = "120363000000000009@newsletter",
            ).allowed,
        )
    }

    @Test
    fun endpointValidationAllowsHttpsAndPrivateLocalModelsOnly() {
        assertTrue(Llm.isValidEndpoint("https://api.openai.com/v1/chat/completions"))
        assertTrue(Llm.isLocalEndpoint("http://192.168.1.20:11434/v1/chat/completions"))
        assertTrue(Llm.isLocalEndpoint("http://localhost:11434/v1/chat/completions"))
        assertTrue(Llm.isLocalEndpoint("http://172.20.0.2:8000/v1"))
        assertTrue(Llm.isLocalEndpoint("http://[::1]:11434/v1/chat/completions"))
        assertFalse(Llm.isLocalEndpoint("http://172.40.0.2:8000/v1"))
        // Hostname prefixes that merely look like private IPv4 addresses are not local.
        assertFalse(Llm.isLocalEndpoint("http://127.evil.com/v1/chat/completions"))
        assertFalse(Llm.isLocalEndpoint("http://10.evil.com/v1/chat/completions"))
        assertFalse(Llm.isLocalEndpoint("http://192.168.evil.com/v1/chat/completions"))
        assertFalse(Llm.isLocalEndpoint("http://172.16.evil.com/v1/chat/completions"))
        assertFalse(Llm.isLocalEndpoint("http://localhost.evil.com/v1/chat/completions"))
        assertFalse(Llm.isLocalEndpoint("http://999.1.1.1/v1/chat/completions"))
        assertFalse(Llm.isLocalEndpoint("http://172.32.0.1/v1/chat/completions"))
        assertFalse(Llm.isValidEndpoint("http://127.evil.com/v1/chat/completions"))
        assertFalse(Llm.isValidEndpoint("http://example.com/v1/chat/completions"))
        assertFalse(Llm.isValidEndpoint("file:///tmp/model"))
        assertEquals(false, Llm.isValidEndpoint(""))
    }
}
