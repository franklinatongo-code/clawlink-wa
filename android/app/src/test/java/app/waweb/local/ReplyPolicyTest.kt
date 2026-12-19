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
    fun endpointValidationAllowsHttpsAndPrivateLocalModelsOnly() {
        assertTrue(Llm.isValidEndpoint("https://api.openai.com/v1/chat/completions"))
        assertTrue(Llm.isLocalEndpoint("http://192.168.1.20:11434/v1/chat/completions"))
        assertTrue(Llm.isLocalEndpoint("http://localhost:11434/v1/chat/completions"))
        assertTrue(Llm.isLocalEndpoint("http://172.20.0.2:8000/v1"))
        assertFalse(Llm.isLocalEndpoint("http://172.40.0.2:8000/v1"))
        assertFalse(Llm.isValidEndpoint("http://example.com/v1/chat/completions"))
        assertFalse(Llm.isValidEndpoint("file:///tmp/model"))
        assertEquals(false, Llm.isValidEndpoint(""))
    }
}
