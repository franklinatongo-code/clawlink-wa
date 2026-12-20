package app.waweb.local

import org.junit.Assert.*
import org.junit.Test

class AttentionAnalyzerTest {
    @Test fun seriousUrgencyIsHighestLevel() {
        assertEquals("SERIOUS", AttentionAnalyzer.analyze("This is urgent, please call immediately")?.level)
        assertEquals("SERIOUS", AttentionAnalyzer.analyze("Payment failed. Account blocked")?.level)
    }
    @Test fun deadlinesAndQuestionsNeedAttention() {
        assertEquals("NEEDS", AttentionAnalyzer.analyze("Can you confirm today?")?.level)
        assertEquals("NEEDS", AttentionAnalyzer.analyze("The deadline is tomorrow")?.level)
    }
    @Test fun ordinaryMessagesAreIgnored() {
        assertNull(AttentionAnalyzer.analyze("Thanks, see you later"))
        assertNull(AttentionAnalyzer.analyze("   "))
    }
    @Test fun caseInsensitiveAndBoundedInput() {
        assertEquals("SERIOUS", AttentionAnalyzer.analyze("EMERGENCY")?.level)
        assertNull(AttentionAnalyzer.analyze("x".repeat(5001)))
    }
}
